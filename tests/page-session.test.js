import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { PageSession } from '../src/content/page-session.js';
import { RouteKind } from '../src/shared/constants.js';
import {
  GROUP,
  PAGE,
  commentNode,
  commentPaginationResponse,
  groupFeedResponse,
  groupHeaderDocument,
  pageTimelineDocument,
  standaloneFeedbackChunk,
  storyNode,
} from './fixtures/facebook-graph.js';

const pageActor = { id: PAGE.id, name: PAGE.name, url: PAGE.url };
const groupTarget = { __typename: 'Group', id: GROUP.id, name: GROUP.name };
const member = { id: '400000000000001', name: 'Member One', url: 'https://web.facebook.com/member.one' };
const otherPage = { id: '500000000000001', name: 'Elsewhere', url: 'https://web.facebook.com/Elsewhere' };

function createSession() {
  return new PageSession({ readLocale: () => 'id' });
}

describe('PageSession', () => {
  it('resolves the page entity from the route and keeps only its posts', () => {
    const session = createSession();
    const ownPost = storyNode({ postId: '1', creationTime: 1_700_000_000, actor: pageActor, url: `${PAGE.url}/posts/1` });
    const foreignPost = storyNode({ postId: '2', creationTime: 1_700_000_000, actor: otherPage, url: `${otherPage.url}/posts/2` });

    assert.equal(session.ingestText(JSON.stringify(pageTimelineDocument([ownPost, foreignPost]))), true);

    const entity = session.findEntity({ kind: RouteKind.PROFILE, key: 'acmestudio' });

    assert.equal(entity.id, PAGE.id);
    assert.equal(entity.category, 'Company');
    assert.deepEqual(session.postsFor(entity).map((post) => post.id), ['1']);
    assert.equal(session.findEntity({ kind: RouteKind.GROUP, key: 'acmestudio' }), null);
  });

  it('matches a group by slug or numeric id and attributes feed posts to it', () => {
    const session = createSession();
    const stories = [
      storyNode({ postId: '10', creationTime: 1_700_000_000, actor: member, to: groupTarget, url: `${GROUP.url}posts/10/` }),
      storyNode({ postId: '11', creationTime: 1_700_000_100, actor: member, to: groupTarget, url: `${GROUP.url}posts/11/` }),
    ];

    session.ingestText(JSON.stringify(groupHeaderDocument()));
    session.ingestText(groupFeedResponse(stories));

    const bySlug = session.findEntity({ kind: RouteKind.GROUP, key: 'acme.builders' });
    const byId = session.findEntity({ kind: RouteKind.GROUP, key: GROUP.id });

    assert.equal(bySlug.id, GROUP.id);
    assert.equal(byId.id, GROUP.id);
    assert.equal(session.postsFor(bySlug).length, 2);
  });

  it('applies metrics that arrive before their story', () => {
    const session = createSession();
    const story = storyNode({ postId: '20', creationTime: 1_700_000_000, actor: pageActor, url: `${PAGE.url}/posts/20` });
    delete story.comet_sections.feedback;

    session.ingestText(JSON.stringify(standaloneFeedbackChunk('20', { reactions: 7, comments: 2, shares: 1 })));
    session.ingestText(JSON.stringify(pageTimelineDocument([story])));

    const entity = session.findEntity({ kind: RouteKind.PROFILE, key: PAGE.id });
    const [post] = session.postsFor(entity);

    assert.deepEqual(post.metrics, { reactions: 7, comments: 2, shares: 1, reactionBreakdown: {} });
  });

  it('updates counts when a post is seen again and clears posts on reset', () => {
    const session = createSession();
    const first = storyNode({ postId: '30', creationTime: 1_700_000_000, actor: pageActor, url: `${PAGE.url}/posts/30`, reactions: 1 });
    const again = storyNode({ postId: '30', creationTime: 1_700_000_000, actor: pageActor, url: `${PAGE.url}/posts/30`, reactions: 5 });

    session.ingestText(JSON.stringify(pageTimelineDocument([first])));
    session.ingestText(JSON.stringify({ data: { node: again } }));

    const entity = session.findEntity({ kind: RouteKind.PROFILE, key: 'acmestudio' });

    assert.equal(session.postsFor(entity)[0].metrics.reactions, 5);
    assert.equal(session.postsFor(entity).length, 1);

    session.reset();

    assert.equal(session.postsFor(entity).length, 0);
    assert.equal(session.findEntity({ kind: RouteKind.PROFILE, key: 'acmestudio' }).id, PAGE.id);
  });

  it('keeps comments on the entity posts and updates them when seen again', () => {
    const session = createSession();
    const commenter = { id: '600000000000001', name: 'Commenter One', url: 'https://web.facebook.com/commenter.one' };
    const preview = commentNode({ postId: '1', commentId: '71', createdTime: 1_700_000_600, author: commenter, text: 'First', reactionsText: '2' });

    const ownPost = storyNode({ postId: '1', creationTime: 1_700_000_000, actor: pageActor, url: `${PAGE.url}/posts/1`, previewComments: [preview] });
    const foreignPost = storyNode({
      postId: '2',
      creationTime: 1_700_000_000,
      actor: otherPage,
      url: `${otherPage.url}/posts/2`,
      previewComments: [commentNode({ postId: '2', commentId: '72', createdTime: 1_700_000_600, author: commenter })],
    });

    session.ingestText(JSON.stringify(pageTimelineDocument([ownPost, foreignPost])));

    assert.equal(session.ingestText(JSON.stringify(commentPaginationResponse([
      commentNode({ postId: '1', commentId: '71', createdTime: 1_700_000_600, author: commenter, text: 'First', reactionsText: '9' }),
      commentNode({ postId: '1', commentId: '73', createdTime: 1_700_001_200, author: commenter, text: 'Second' }),
    ]))), true);

    const entity = session.findEntity({ kind: RouteKind.PROFILE, key: 'acmestudio' });
    const comments = session.commentsFor(session.postsFor(entity));

    assert.deepEqual(comments.map((comment) => [comment.id, comment.reactions]), [['71', 9], ['73', 0]]);
    assert.equal(session.stats().commentsInMemory, 3);

    session.reset();

    assert.equal(session.stats().commentsInMemory, 0);
  });

  it('carries posts, comments and progress to a new page through a snapshot', () => {
    const source = createSession();
    const commenter = { id: '600000000000001', name: 'Commenter One', url: 'https://web.facebook.com/commenter.one' };
    const story = storyNode({
      postId: '1',
      creationTime: 1_700_000_000,
      actor: pageActor,
      url: `${PAGE.url}/posts/1`,
      comments: 4,
      previewComments: [commentNode({ postId: '1', commentId: '81', createdTime: 1_700_000_600, author: commenter, text: 'Hi' })],
    });
    const foreign = storyNode({ postId: '2', creationTime: 1_700_000_000, actor: otherPage, url: `${otherPage.url}/posts/2` });

    source.ingestText(JSON.stringify(pageTimelineDocument([story, foreign])));

    const entity = source.findEntity({ kind: RouteKind.PROFILE, key: 'acmestudio' });

    source.markCommentsCollected('1', 5_000);

    const snapshot = JSON.parse(JSON.stringify(source.snapshot(entity)));
    const target = createSession();

    assert.deepEqual(snapshot.posts.map((post) => post.id), ['1']);

    target.restore(snapshot);

    const restored = target.entityById(entity.id);

    assert.equal(restored.category, 'Company');
    assert.deepEqual(target.postsFor(restored).map((post) => [post.id, post.commentsCollectedAt]), [['1', 5_000]]);
    assert.equal(target.commentCountFor('1'), 1);
    assert.equal(target.stats().responsesParsed, 1);
  });

  it('reports parsing statistics and ignores unrelated responses', () => {
    const session = createSession();

    assert.equal(session.ingestText('{"data":{"viewer":{"notifications_unseen_count":0}}}'), false);
    assert.equal(session.stats().responsesParsed, 1);
    assert.equal(session.stats().postsInMemory, 0);
  });
});
