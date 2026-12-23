import { MAX_COMMENTS_PER_POST, selectCommentTargets, urlMatchesTarget, withHost } from '../shared/collection/comment-targets.js';
import { AUTO_SCROLL_BATCH_SIZES, AutoScrollStopReason, COMMENT_RUN_POST_COUNTS, MessageType, RouteKind } from '../shared/constants.js';
import { parseFacebookRoute } from '../shared/facebook/route-parser.js';
import { AutoScroller } from './auto-scroller.js';
import { CommentLoader, CommentLoadOutcome } from './comment-loader.js';
import { readDomEntity } from './dom-entity-reader.js';
import { EmbeddedDataReader } from './embedded-data-reader.js';
import { EntityRecorder } from './entity-recorder.js';
import { isExtensionContextValid, sendRuntimeMessage } from './extension-context.js';
import { IngestQueue } from './ingest-queue.js';
import { NavigationWatcher } from './navigation-watcher.js';
import { NetworkBridge } from './network-bridge.js';
import { PageSession } from './page-session.js';
import { PanelPorts } from './panel-ports.js';

const CHANGE_FLUSH_DELAY_MS = 400;
const CLAIM_TIMEOUT_MS = 5000;
const NO_CLAIM = Object.freeze({ snapshot: null, task: null });

const COLLECTED_OUTCOMES = new Set([
  CommentLoadOutcome.TARGET_REACHED,
  CommentLoadOutcome.END_OF_COMMENTS,
  CommentLoadOutcome.NO_COMMENTS,
]);

export function start({ bufferedResponses }) {
  new ContentController().start(bufferedResponses);
}

class ContentController {
  #session = new PageSession({ readLocale: readPageLocale });
  #queue = new IngestQueue((text) => this.#ingest(text));
  #bridge = new NetworkBridge((text) => this.#queue.push(text));
  #embeddedData = new EmbeddedDataReader((text) => this.#queue.push(text));
  #navigation = new NavigationWatcher(() => this.#handleNavigation());
  #panelPorts = new PanelPorts();
  #recorder = new EntityRecorder();
  #revision = 0;
  #flushTimer = null;
  #commentRunEntityId = null;

  #autoScroller = new AutoScroller({
    countPosts: () => this.#currentPosts(this.#currentEntity()).length,
    onChange: () => this.#markChanged(),
  });

  #commentLoader = new CommentLoader({
    countComments: (postId) => this.#session.commentCountFor(postId),
    onProgress: () => this.#markChanged(),
  });

  #handleMessage = (message, _sender, sendResponse) => {
    switch (message?.type) {
      case MessageType.GET_TAB_STATE:
        sendResponse(this.#buildState());

        return false;

      case MessageType.START_AUTO_SCROLL:
        this.#autoScroller.start(normalizeBatchSize(message.batchSize));
        sendResponse({ ok: true });

        return false;

      case MessageType.STOP_AUTO_SCROLL:
        this.#autoScroller.stop(AutoScrollStopReason.STOPPED);
        sendResponse({ ok: true });

        return false;

      case MessageType.RESET_COLLECTION:
        this.#autoScroller.stop(AutoScrollStopReason.STOPPED);
        this.#session.reset();
        this.#markChanged();
        sendResponse({ ok: true });

        return false;

      case MessageType.START_COMMENT_RUN:
        this.#beginCommentRun(normalizePostCount(message.postCount))
          .then(sendResponse, (error) => sendResponse({ ok: false, error: String(error) }));

        return true;

      case MessageType.CANCEL_COMMENT_TASK:
        sendResponse({ cancelled: this.#commentLoader.stop(CommentLoadOutcome.STOPPED) });

        return false;

      default:
        return false;
    }
  };

  async start(bufferedResponses) {
    this.#queue.pause();
    this.#bridge.connect();
    bufferedResponses.forEach((text) => this.#queue.push(text));
    this.#embeddedData.start();

    const claim = await this.#claimCommentTask();

    if (claim.snapshot) {
      this.#session.restore(claim.snapshot);
    }

    this.#queue.resume();
    this.#navigation.start();
    this.#panelPorts.listen();

    chrome.runtime.onMessage.addListener(this.#handleMessage);

    if (claim.task) {
      this.#runCommentTask(claim.task);
    } else if (claim.snapshot) {
      this.#markChanged();
    }
  }

  #dispose() {
    this.#bridge.disconnect();
    this.#queue.clear();
    this.#embeddedData.stop();
    this.#navigation.stop();
    this.#autoScroller.stop(AutoScrollStopReason.STOPPED);
    this.#commentLoader.stop(CommentLoadOutcome.STOPPED);
    this.#panelPorts.close();
    clearTimeout(this.#flushTimer);
  }

  #ingest(text) {
    if (!isExtensionContextValid()) {
      this.#dispose();

      return;
    }

    if (this.#session.ingestText(text)) {
      this.#markChanged();
    }
  }

  #handleNavigation() {
    this.#autoScroller.stop(AutoScrollStopReason.NAVIGATED);

    const task = this.#commentLoader.task;

    if (task && !urlMatchesTarget(location.href, task.target)) {
      this.#commentLoader.stop(CommentLoadOutcome.NAVIGATED);
    }

    this.#markChanged();
  }

  async #claimCommentTask() {
    const timeout = new Promise((resolve) => setTimeout(() => resolve(NO_CLAIM), CLAIM_TIMEOUT_MS));
    const claim = sendRuntimeMessage({ type: MessageType.CLAIM_COMMENT_TASK, url: location.href }).catch(() => NO_CLAIM);

    return (await Promise.race([claim, timeout])) ?? NO_CLAIM;
  }

  async #beginCommentRun(postCount) {
    const entity = this.#currentEntity();

    if (!entity || this.#commentLoader.task) {
      return { ok: false };
    }

    this.#autoScroller.stop(AutoScrollStopReason.STOPPED);
    await this.#queue.whenIdle();

    const posts = this.#currentPosts(entity);

    const queue = selectCommentTargets(posts, this.#session.commentsFor(posts), postCount)
      .map((target) => ({ ...target, url: withHost(target.url, location.host) }));

    if (queue.length === 0) {
      return { ok: false };
    }

    return sendRuntimeMessage({
      type: MessageType.BEGIN_COMMENT_RUN,
      entityId: entity.id,
      queue,
      returnUrl: location.href,
      perPostLimit: MAX_COMMENTS_PER_POST,
      snapshot: this.#session.snapshot(entity),
    });
  }

  async #runCommentTask(task) {
    this.#commentRunEntityId = task.entityId;
    this.#markChanged();

    const result = await this.#commentLoader.run(task);
    const navigated = result.outcome === CommentLoadOutcome.NAVIGATED;

    if (COLLECTED_OUTCOMES.has(result.outcome)) {
      this.#session.markCommentsCollected(task.target.postId);
    }

    await this.#queue.whenIdle();
    this.#markChanged();

    await sendRuntimeMessage({
      type: MessageType.FINISH_COMMENT_TASK,
      loaded: result.loaded,
      navigated,
      snapshot: navigated ? null : this.#session.snapshot(this.#session.entityById(task.entityId)),
    }).catch((error) => console.warn('[FB Analytics] Could not report loaded comments.', error));
  }

  #markChanged() {
    this.#revision += 1;

    if (this.#flushTimer === null) {
      this.#flushTimer = setTimeout(() => this.#flushChanges(), CHANGE_FLUSH_DELAY_MS);
    }
  }

  #flushChanges() {
    this.#flushTimer = null;

    if (!isExtensionContextValid()) {
      this.#dispose();

      return;
    }

    this.#recorder.record(this.#currentEntity());
    this.#panelPorts.broadcast({ type: MessageType.TAB_STATE_CHANGED, revision: this.#revision });
  }

  #currentEntity() {
    const route = parseFacebookRoute(location.href);
    const runEntity = this.#commentRunEntityId ? this.#session.entityById(this.#commentRunEntityId) : null;

    if (route.kind === RouteKind.NONE) {
      return runEntity;
    }

    return this.#session.findEntity(route) ?? runEntity ?? readDomEntity(route, readPageLocale());
  }

  #currentPosts(entity) {
    return entity ? this.#session.postsFor(entity) : [];
  }

  #buildState() {
    const entity = this.#currentEntity();
    const posts = this.#currentPosts(entity);

    return {
      revision: this.#revision,
      url: location.href,
      route: parseFacebookRoute(location.href),
      entity,
      posts,
      comments: this.#session.commentsFor(posts),
      collection: this.#session.stats(),
      autoScroll: this.#autoScroller.status(),
      commentTask: this.#commentTaskStatus(),
    };
  }

  #commentTaskStatus() {
    const task = this.#commentLoader.task;

    if (!task) {
      return null;
    }

    return {
      postId: task.target.postId,
      position: task.position,
      count: task.count,
      total: task.target.comments,
      loaded: this.#session.commentCountFor(task.target.postId),
    };
  }
}

function readPageLocale() {
  return document.documentElement?.lang || navigator.language;
}

function normalizeBatchSize(value) {
  return AUTO_SCROLL_BATCH_SIZES.includes(value) ? value : AUTO_SCROLL_BATCH_SIZES[1];
}

function normalizePostCount(value) {
  return COMMENT_RUN_POST_COUNTS.includes(value) ? value : COMMENT_RUN_POST_COUNTS[1];
}
