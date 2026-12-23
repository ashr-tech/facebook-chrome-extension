import { CommentRunStatus } from '../constants.js';

const RUN_KEY_PREFIX = 'commentRun:';
const SNAPSHOT_KEY_PREFIX = 'commentSnapshot:';

export function commentRunKeyFor(tabId) {
  return `${RUN_KEY_PREFIX}${tabId}`;
}

export function isCommentRunActive(run) {
  return run?.status === CommentRunStatus.RUNNING || run?.status === CommentRunStatus.RETURNING;
}

function snapshotKeyFor(tabId) {
  return `${SNAPSHOT_KEY_PREFIX}${tabId}`;
}

export class CommentRunStore {
  #storage;

  constructor(storage = chrome.storage.session) {
    this.#storage = storage;
  }

  async loadRun(tabId) {
    const key = commentRunKeyFor(tabId);
    const stored = await this.#storage.get(key);

    return stored[key] ?? null;
  }

  async saveRun(run) {
    await this.#storage.set({ [commentRunKeyFor(run.tabId)]: run });
  }

  async loadSnapshot(tabId) {
    const key = snapshotKeyFor(tabId);
    const stored = await this.#storage.get(key);

    return stored[key] ?? null;
  }

  async saveSnapshot(tabId, snapshot) {
    await this.#storage.set({ [snapshotKeyFor(tabId)]: snapshot });
  }

  async clearSnapshot(tabId) {
    await this.#storage.remove(snapshotKeyFor(tabId));
  }

  async clear(tabId) {
    await this.#storage.remove([commentRunKeyFor(tabId), snapshotKeyFor(tabId)]);
  }
}
