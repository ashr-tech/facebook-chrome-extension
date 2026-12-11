import { AUTO_SCROLL_BATCH_SIZES, AutoScrollStopReason, MessageType, RouteKind } from '../shared/constants.js';
import { parseFacebookRoute } from '../shared/facebook/route-parser.js';
import { AutoScroller } from './auto-scroller.js';
import { readDomEntity } from './dom-entity-reader.js';
import { EmbeddedDataReader } from './embedded-data-reader.js';
import { EntityRecorder } from './entity-recorder.js';
import { isExtensionContextValid } from './extension-context.js';
import { IngestQueue } from './ingest-queue.js';
import { NavigationWatcher } from './navigation-watcher.js';
import { NetworkBridge } from './network-bridge.js';
import { PageSession } from './page-session.js';
import { PanelPorts } from './panel-ports.js';

const CHANGE_FLUSH_DELAY_MS = 400;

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

  #autoScroller = new AutoScroller({
    countPosts: () => this.#currentPosts(this.#currentEntity()).length,
    onChange: () => this.#markChanged(),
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

      default:
        return false;
    }
  };

  start(bufferedResponses) {
    this.#bridge.connect();
    bufferedResponses.forEach((text) => this.#queue.push(text));

    this.#embeddedData.start();
    this.#navigation.start();
    this.#panelPorts.listen();

    chrome.runtime.onMessage.addListener(this.#handleMessage);
  }

  #dispose() {
    this.#bridge.disconnect();
    this.#queue.clear();
    this.#embeddedData.stop();
    this.#navigation.stop();
    this.#autoScroller.stop(AutoScrollStopReason.STOPPED);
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
    this.#markChanged();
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

    if (route.kind === RouteKind.NONE) {
      return null;
    }

    return this.#session.findEntity(route) ?? readDomEntity(route, readPageLocale());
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
    };
  }
}

function readPageLocale() {
  return document.documentElement?.lang || navigator.language;
}

function normalizeBatchSize(value) {
  return AUTO_SCROLL_BATCH_SIZES.includes(value) ? value : AUTO_SCROLL_BATCH_SIZES[1];
}
