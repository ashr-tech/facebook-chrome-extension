import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { CommentRunCoordinator } from '../src/background/comment-run-coordinator.js';
import { CommentRunStatus, CommentRunStopReason, MessageType } from '../src/shared/constants.js';
import { CommentRunStore } from '../src/shared/storage/comment-run-store.js';

const TAB_ID = 7;
const RETURN_URL = 'https://web.facebook.com/acme';
const SNAPSHOT = { posts: [{ id: '1' }], comments: [] };

const QUEUE = [
  { postId: '1', url: 'https://web.facebook.com/acme/posts/pfbid0first', comments: 40, tokens: ['1', 'pfbid0first'] },
  { postId: '2', url: 'https://web.facebook.com/groups/acme/permalink/2000002/', comments: 10, tokens: ['2', '2000002'] },
];

class MemoryStorage {
  #values = new Map();
  #rejectKeyPrefix;

  constructor({ rejectKeyPrefix = null } = {}) {
    this.#rejectKeyPrefix = rejectKeyPrefix;
  }

  async get(keys) {
    const list = Array.isArray(keys) ? keys : [keys];

    return Object.fromEntries(list.filter((key) => this.#values.has(key)).map((key) => [key, structuredClone(this.#values.get(key))]));
  }

  async set(items) {
    if (this.#rejectKeyPrefix && Object.keys(items).some((key) => key.startsWith(this.#rejectKeyPrefix))) {
      throw new Error('QUOTA_BYTES quota exceeded');
    }

    Object.entries(items).forEach(([key, value]) => this.#values.set(key, structuredClone(value)));
  }

  async remove(keys) {
    (Array.isArray(keys) ? keys : [keys]).forEach((key) => this.#values.delete(key));
  }
}

function createCoordinator({ storage = new MemoryStorage(), cancelResponse = { cancelled: true } } = {}) {
  const navigations = [];
  const messages = [];

  const tabs = {
    update: async (tabId, { url }) => navigations.push([tabId, url]),
    sendMessage: async (tabId, message) => {
      messages.push([tabId, message.type]);

      if (cancelResponse instanceof Error) {
        throw cancelResponse;
      }

      return cancelResponse;
    },
  };

  const store = new CommentRunStore(storage);
  const coordinator = new CommentRunCoordinator({ store, tabs, now: () => 1_000 });

  return { coordinator, store, navigations, messages };
}

function beginRun(coordinator) {
  return coordinator.begin(TAB_ID, { entityId: 'p1', queue: QUEUE, returnUrl: RETURN_URL, perPostLimit: 500, snapshot: SNAPSHOT });
}

describe('CommentRunCoordinator', () => {
  it('opens each target in turn, then returns to the page and hands the collected data back', async () => {
    const { coordinator, store, navigations } = createCoordinator();

    assert.deepEqual(await beginRun(coordinator), { ok: true });
    assert.deepEqual(navigations.at(-1), [TAB_ID, QUEUE[0].url]);

    const firstClaim = await coordinator.claim(TAB_ID, `${QUEUE[0].url}?_rdc=1`);

    assert.deepEqual(firstClaim.snapshot, SNAPSHOT);
    assert.deepEqual(firstClaim.task, { entityId: 'p1', target: QUEUE[0], limit: 500, position: 1, count: 2 });

    await coordinator.complete(TAB_ID, { snapshot: { ...SNAPSHOT, comments: [{ id: 'c1' }] }, loaded: 1 });

    assert.deepEqual(navigations.at(-1), [TAB_ID, QUEUE[1].url]);

    const secondClaim = await coordinator.claim(TAB_ID, 'https://web.facebook.com/groups/acme/posts/2000002/');

    assert.equal(secondClaim.task.position, 2);
    assert.deepEqual(secondClaim.snapshot.comments, [{ id: 'c1' }]);

    await coordinator.complete(TAB_ID, { snapshot: { ...SNAPSHOT, comments: [{ id: 'c1' }, { id: 'c2' }] }, loaded: 1 });

    assert.deepEqual(navigations.at(-1), [TAB_ID, RETURN_URL]);
    assert.equal((await store.loadRun(TAB_ID)).status, CommentRunStatus.RETURNING);

    const returnClaim = await coordinator.claim(TAB_ID, RETURN_URL);
    const run = await store.loadRun(TAB_ID);

    assert.equal(returnClaim.task, null);
    assert.equal(returnClaim.snapshot.comments.length, 2);
    assert.equal(run.status, CommentRunStatus.FINISHED);
    assert.equal(run.stopReason, CommentRunStopReason.COMPLETED);
    assert.equal(run.postsCompleted, 2);
    assert.equal(run.commentsLoaded, 2);
    assert.equal(await store.loadSnapshot(TAB_ID), null);
    assert.deepEqual(await coordinator.claim(TAB_ID, RETURN_URL), { snapshot: null, task: null });
  });

  it('cancels the post being loaded and goes back when stopped', async () => {
    const { coordinator, store, navigations, messages } = createCoordinator();

    await beginRun(coordinator);
    await coordinator.claim(TAB_ID, QUEUE[0].url);
    await coordinator.stop(TAB_ID);

    assert.deepEqual(messages, [[TAB_ID, MessageType.CANCEL_COMMENT_TASK]]);
    assert.equal(navigations.length, 1);

    await coordinator.complete(TAB_ID, { snapshot: SNAPSHOT, loaded: 3 });

    assert.deepEqual(navigations.at(-1), [TAB_ID, RETURN_URL]);

    await coordinator.claim(TAB_ID, RETURN_URL);

    const run = await store.loadRun(TAB_ID);

    assert.equal(run.status, CommentRunStatus.FINISHED);
    assert.equal(run.stopReason, CommentRunStopReason.STOPPED);
    assert.equal(run.commentsLoaded, 3);
  });

  it('goes straight back when stopped while no post is loading', async () => {
    const { coordinator, navigations } = createCoordinator({ cancelResponse: new Error('Receiving end does not exist.') });

    await beginRun(coordinator);
    await coordinator.stop(TAB_ID);

    assert.deepEqual(navigations.at(-1), [TAB_ID, RETURN_URL]);
  });

  it('keeps the data for the page it returns to when a stopped post finishes loading first', async () => {
    const { coordinator, store } = createCoordinator({ cancelResponse: { cancelled: false } });

    await beginRun(coordinator);
    await coordinator.stop(TAB_ID);

    const postClaim = await coordinator.claim(TAB_ID, QUEUE[0].url);

    assert.equal(postClaim.task, null);
    assert.deepEqual(postClaim.snapshot, SNAPSHOT);
    assert.equal((await store.loadRun(TAB_ID)).status, CommentRunStatus.RETURNING);

    const returnClaim = await coordinator.claim(TAB_ID, RETURN_URL);

    assert.deepEqual(returnClaim.snapshot, SNAPSHOT);
    assert.equal((await store.loadRun(TAB_ID)).status, CommentRunStatus.FINISHED);
  });

  it('ends the run when the tab lands somewhere other than the next post', async () => {
    const { coordinator, store } = createCoordinator();

    await beginRun(coordinator);

    const claim = await coordinator.claim(TAB_ID, 'https://web.facebook.com/somewhere-else');
    const run = await store.loadRun(TAB_ID);

    assert.equal(claim.task, null);
    assert.deepEqual(claim.snapshot, SNAPSHOT);
    assert.equal(run.status, CommentRunStatus.FINISHED);
    assert.equal(run.stopReason, CommentRunStopReason.NAVIGATED);
  });

  it('refuses to start when the collected data does not fit in session storage', async () => {
    const { coordinator, store, navigations } = createCoordinator({ storage: new MemoryStorage({ rejectKeyPrefix: 'commentSnapshot:' }) });

    assert.deepEqual(await beginRun(coordinator), { ok: false, stopReason: CommentRunStopReason.STORAGE_FULL });
    assert.equal(navigations.length, 0);
    assert.equal((await store.loadRun(TAB_ID)).stopReason, CommentRunStopReason.STORAGE_FULL);
  });

  it('forgets the run when its tab closes', async () => {
    const { coordinator, store } = createCoordinator();

    await beginRun(coordinator);
    await coordinator.discard(TAB_ID);

    assert.equal(await store.loadRun(TAB_ID), null);
    assert.equal(await store.loadSnapshot(TAB_ID), null);
  });
});
