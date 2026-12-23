import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { MAX_COMMENTS_PER_POST, selectCommentTargets, urlMatchesTarget, withHost } from '../src/shared/collection/comment-targets.js';

function post(id, comments, { url = `https://www.facebook.com/acme/posts/pfbid0${id}`, collected = false } = {}) {
  return {
    id,
    url,
    metrics: comments == null ? null : { reactions: 0, comments, shares: 0, reactionBreakdown: {} },
    commentsCollectedAt: collected ? 1 : null,
  };
}

function loadedComments(postId, count) {
  return Array.from({ length: count }, (_, index) => ({ id: `${postId}-${index}`, postId }));
}

describe('selectCommentTargets', () => {
  it('picks the most-discussed posts that still have comments to load', () => {
    const posts = [
      post('1', 12),
      post('2', 300),
      post('3', 0),
      post('4', null),
      post('5', 80, { collected: true }),
      post('6', 40),
      post('7', 2),
      post('8', 50, { url: null }),
    ];

    const targets = selectCommentTargets(posts, loadedComments('7', 2), 3);

    assert.deepEqual(targets.map((target) => [target.postId, target.comments]), [['2', 300], ['6', 40], ['1', 12]]);
    assert.deepEqual(targets[0].tokens, ['2', 'pfbid02']);
  });

  it('treats a post as done once the per-post limit is loaded', () => {
    const busy = post('9', MAX_COMMENTS_PER_POST * 3);

    assert.equal(selectCommentTargets([busy], loadedComments('9', MAX_COMMENTS_PER_POST), 5).length, 0);
    assert.equal(selectCommentTargets([busy], loadedComments('9', MAX_COMMENTS_PER_POST - 1), 5).length, 1);
  });

  it('recognises a target by its post id or permalink token after Facebook rewrites the URL', () => {
    const [target] = selectCommentTargets([post('3333333333333333', 5, { url: 'https://www.facebook.com/groups/acme/permalink/3333333333333333/' })], [], 1);

    assert.equal(urlMatchesTarget('https://web.facebook.com/groups/acme/posts/3333333333333333/?comment_id=1', target), true);
    assert.equal(urlMatchesTarget('https://web.facebook.com/groups/acme/', target), false);
    assert.equal(urlMatchesTarget(undefined, target), false);
  });

  it('moves a permalink onto the host the tab already uses', () => {
    assert.equal(withHost('https://www.facebook.com/acme/posts/pfbid0x?ref=1', 'web.facebook.com'), 'https://web.facebook.com/acme/posts/pfbid0x?ref=1');
  });
});
