import { urlMatchesTarget } from '../shared/collection/comment-targets.js';
import { CommentRunStatus, CommentRunStopReason, MessageType } from '../shared/constants.js';

const EMPTY_CLAIM = Object.freeze({ snapshot: null, task: null });

export class CommentRunCoordinator {
  #store;
  #tabs;
  #now;
  #queues = new Map();

  constructor({ store, tabs, now = Date.now }) {
    this.#store = store;
    this.#tabs = tabs;
    this.#now = now;
  }

  begin(tabId, { entityId, queue, returnUrl, perPostLimit, snapshot }) {
    return this.#serialize(tabId, async () => {
      const run = {
        tabId,
        entityId,
        queue,
        returnUrl,
        perPostLimit,
        status: CommentRunStatus.RUNNING,
        index: 0,
        postsCompleted: 0,
        commentsLoaded: 0,
        startedAt: this.#now(),
        finishedAt: null,
        stopReason: null,
      };

      if (!(await this.#trySaveSnapshot(tabId, snapshot))) {
        await this.#store.saveRun(this.#finished(run, CommentRunStopReason.STORAGE_FULL));

        return { ok: false, stopReason: CommentRunStopReason.STORAGE_FULL };
      }

      await this.#store.saveRun(run);
      await this.#tabs.update(tabId, { url: queue[0].url });

      return { ok: true };
    });
  }

  claim(tabId, url) {
    return this.#serialize(tabId, async () => {
      const run = await this.#store.loadRun(tabId);

      if (!run || run.status === CommentRunStatus.FINISHED) {
        return EMPTY_CLAIM;
      }

      const snapshot = await this.#store.loadSnapshot(tabId);
      const target = run.queue[run.index];
      const isOnTarget = target != null && urlMatchesTarget(url, target);

      if (run.status === CommentRunStatus.RETURNING) {
        if (!isOnTarget) {
          await this.#finish(run, run.stopReason);
        }

        return { snapshot, task: null };
      }

      if (!isOnTarget) {
        await this.#finish(run, CommentRunStopReason.NAVIGATED);

        return { snapshot, task: null };
      }

      return {
        snapshot,
        task: {
          entityId: run.entityId,
          target,
          limit: run.perPostLimit,
          position: run.index + 1,
          count: run.queue.length,
        },
      };
    });
  }

  complete(tabId, { snapshot, loaded = 0, navigated = false }) {
    return this.#serialize(tabId, async () => {
      const run = await this.#store.loadRun(tabId);

      if (!run || run.status === CommentRunStatus.FINISHED) {
        return { ok: false };
      }

      if (navigated) {
        await this.#finish(run, CommentRunStopReason.NAVIGATED);

        return { ok: true };
      }

      if (!(await this.#trySaveSnapshot(tabId, snapshot))) {
        await this.#finish(run, CommentRunStopReason.STORAGE_FULL);

        return { ok: false };
      }

      const progressed = {
        ...run,
        index: run.index + 1,
        postsCompleted: run.postsCompleted + 1,
        commentsLoaded: run.commentsLoaded + loaded,
      };

      const isReturning = run.status === CommentRunStatus.RETURNING || progressed.index >= run.queue.length;

      const next = isReturning
        ? { ...progressed, status: CommentRunStatus.RETURNING, stopReason: run.stopReason ?? CommentRunStopReason.COMPLETED }
        : progressed;

      await this.#store.saveRun(next);
      await this.#tabs.update(tabId, { url: isReturning ? next.returnUrl : next.queue[next.index].url });

      return { ok: true };
    });
  }

  stop(tabId) {
    return this.#serialize(tabId, async () => {
      const run = await this.#store.loadRun(tabId);

      if (run?.status !== CommentRunStatus.RUNNING) {
        return { ok: false };
      }

      await this.#store.saveRun({ ...run, status: CommentRunStatus.RETURNING, stopReason: CommentRunStopReason.STOPPED });

      const response = await this.#tabs.sendMessage(tabId, { type: MessageType.CANCEL_COMMENT_TASK }).catch(() => null);

      if (!response?.cancelled) {
        await this.#tabs.update(tabId, { url: run.returnUrl });
      }

      return { ok: true };
    });
  }

  discard(tabId) {
    return this.#serialize(tabId, () => this.#store.clear(tabId));
  }

  async #trySaveSnapshot(tabId, snapshot) {
    try {
      await this.#store.saveSnapshot(tabId, snapshot);

      return true;
    } catch {
      return false;
    }
  }

  async #finish(run, stopReason) {
    await this.#store.saveRun(this.#finished(run, stopReason));
    await this.#store.clearSnapshot(run.tabId);
  }

  #finished(run, stopReason) {
    return { ...run, status: CommentRunStatus.FINISHED, stopReason, finishedAt: this.#now() };
  }

  #serialize(tabId, task) {
    const previous = this.#queues.get(tabId) ?? Promise.resolve();
    const next = previous.catch(() => {}).then(task);

    this.#queues.set(tabId, next);

    next.finally(() => {
      if (this.#queues.get(tabId) === next) {
        this.#queues.delete(tabId);
      }
    }).catch(() => {});

    return next;
  }
}
