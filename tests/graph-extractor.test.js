import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { AudienceKind, EntityKind, PostType } from '../src/shared/constants.js';
import { decodeCommentId } from '../src/shared/facebook/comment-parser.js';
import { extractGraphRecords, GraphRecordKind } from '../src/shared/facebook/graph-extractor.js';
import { readJsonPayloads } from '../src/shared/facebook/response-reader.js';
import {
  GROUP,
  LIKE_ID,
  LOVE_ID,
  PAGE,
  albumAttachment,
  commentNode,
  commentPaginationResponse,
  groupFeedResponse,
  groupHeaderDocument,
  linkAttachment,
  pageTimelineDocument,
  photoAttachment,
  reelAttachment,
  standaloneFeedbackChunk,
  storyNode,
  videoAttachment,
} from './fixtures/facebook-graph.js';

const CONTEXT = { locale: 'id', capturedAt: 1_000 };
const pageActor = { id: PAGE.id, name: PAGE.name, url: PAGE.url };
const commenter = { id: '600000000000001', name: 'Commenter One', url: 'https://web.facebook.com/commenter.one' };

function recordsOf(kind, records) {
  return records.filter((record) => record.kind === kind);
}

describe('extractGraphRecords', () => {
  it('reads page header, category and timeline posts from embedded page data', () => {
    const story = storyNode({
      postId: '11',
      creationTime: 1_796_958_008,
      actor: pageActor,
      text: 'Launch day #Acme #launch',
      url: `${PAGE.url}/posts/pfbid0abc`,
      reactions: 75,
      comments: 28,
      shares: 5,
      topReactions: [[LIKE_ID, 55], [LOVE_ID, 20]],
      attachments: photoAttachment(),
    });

    const records = extractGraphRecords(pageTimelineDocument([story]), CONTEXT);
    const [entityRecord] = recordsOf(GraphRecordKind.ENTITY, records);
    const posts = recordsOf(GraphRecordKind.POST, records);

    assert.equal(entityRecord.entity.kind, EntityKind.PAGE);
    assert.equal(entityRecord.entity.id, PAGE.id);
    assert.equal(entityRecord.entity.pageId, PAGE.pageId);
    assert.equal(entityRecord.entity.slug, 'acmestudio');
    assert.deepEqual(entityRecord.entity.audience, { kind: AudienceKind.FOLLOWERS, count: 1_200_000, exact: false, text: '1,2 jt pengikut' });
    assert.deepEqual(recordsOf(GraphRecordKind.PAGE_CATEGORY, records), [{ kind: GraphRecordKind.PAGE_CATEGORY, pageId: PAGE.pageId, category: 'Company' }]);

    assert.equal(posts.length, 1);
    assert.deepEqual(posts[0].post, {
      id: '11',
      url: `${PAGE.url}/posts/pfbid0abc`,
      createdAt: 1_796_958_008_000,
      authors: [pageActor],
      target: null,
      groupKey: null,
      text: 'Launch day #Acme #launch',
      hashtags: ['#acme', '#launch'],
      type: PostType.PHOTO,
      metrics: { reactions: 75, comments: 28, shares: 5, reactionBreakdown: { like: 55, love: 20 } },
      capturedAt: 1_000,
    });
  });

  it('reads every streamed story from a group feed response', () => {
    const member = { id: '400000000000001', name: 'Member One', url: 'https://web.facebook.com/member.one' };
    const to = { __typename: 'Group', id: GROUP.id, name: GROUP.name };

    const stories = [
      storyNode({ postId: '21', creationTime: 1_796_367_859, actor: member, to, url: `${GROUP.url}posts/21/`, reactions: 3 }),
      storyNode({ postId: '22', creationTime: 1_796_025_145, actor: member, to, url: `${GROUP.url}posts/22/`, attachments: albumAttachment(22) }),
      storyNode({ postId: '23', creationTime: 1_795_492_931, actor: member, to, url: `${GROUP.url}posts/23/`, attachments: linkAttachment() }),
    ];

    const payloads = readJsonPayloads(groupFeedResponse(stories));
    const posts = payloads.flatMap((payload) => recordsOf(GraphRecordKind.POST, extractGraphRecords(payload, CONTEXT)));

    assert.equal(payloads.length, 4);
    assert.deepEqual(posts.map((record) => record.post.id), ['21', '22', '23']);
    assert.deepEqual(posts.map((record) => record.post.type), [PostType.TEXT, PostType.ALBUM, PostType.LINK]);
    assert.deepEqual(posts[0].post.target, { id: GROUP.id, name: GROUP.name, isGroup: true });
    assert.equal(posts[0].post.groupKey, 'acme.builders');
    assert.equal(posts[0].post.metrics.reactions, 3);
  });

  it('prefers the exact member count when it agrees with the formatted text', () => {
    const [record] = recordsOf(GraphRecordKind.ENTITY, extractGraphRecords(groupHeaderDocument(), CONTEXT));

    assert.equal(record.entity.kind, EntityKind.GROUP);
    assert.equal(record.entity.slug, 'acme.builders');
    assert.equal(record.entity.privacyText, 'Grup Privat');
    assert.deepEqual(record.entity.audience, { kind: AudienceKind.MEMBERS, count: 19_090, exact: true, text: '19,1 rb anggota' });
  });

  it('ignores a facepile count that does not match the member count', () => {
    const document = groupHeaderDocument({ facepileCount: 12 });
    const [record] = recordsOf(GraphRecordKind.ENTITY, extractGraphRecords(document, CONTEXT));

    assert.deepEqual(record.entity.audience, { kind: AudienceKind.MEMBERS, count: 19_100, exact: false, text: '19,1 rb anggota' });
  });

  it('emits standalone feedback chunks as metrics records', () => {
    const records = extractGraphRecords(standaloneFeedbackChunk('31', { reactions: 9, comments: 4, shares: 1 }), CONTEXT);

    assert.deepEqual(records, [{
      kind: GraphRecordKind.METRICS,
      postId: '31',
      metrics: { reactions: 9, comments: 4, shares: 1, reactionBreakdown: {} },
    }]);
  });

  it('tells reels apart from regular videos', () => {
    const reel = storyNode({ postId: '51', creationTime: 1_700_000_000, actor: pageActor, url: `${PAGE.url}/posts/51`, attachments: reelAttachment() });
    const video = storyNode({ postId: '52', creationTime: 1_700_000_000, actor: pageActor, url: `${PAGE.url}/posts/52`, attachments: videoAttachment() });

    const posts = recordsOf(GraphRecordKind.POST, extractGraphRecords({ data: { edges: [{ node: reel }, { node: video }] } }, CONTEXT));

    assert.deepEqual(posts.map((record) => record.post.type), [PostType.REEL, PostType.VIDEO]);
  });

  it('classifies a reshared post and does not count the inner story separately', () => {
    const inner = storyNode({ postId: '41', creationTime: 1_700_000_000, actor: pageActor, url: `${PAGE.url}/posts/41` });
    const outer = storyNode({ postId: '42', creationTime: 1_700_000_100, actor: pageActor, url: `${PAGE.url}/posts/42`, attachedStory: inner });

    const posts = recordsOf(GraphRecordKind.POST, extractGraphRecords({ data: { node: outer } }, CONTEXT));

    assert.deepEqual(posts.map((record) => [record.post.id, record.post.type]), [['42', PostType.SHARE]]);
  });
});

describe('comment extraction', () => {
  it('reads preview comments inside a feed story and links each one to its post', () => {
    const story = storyNode({
      postId: '61',
      creationTime: 1_700_000_000,
      actor: pageActor,
      url: `${PAGE.url}/posts/61`,
      comments: 2,
      previewComments: [
        commentNode({ postId: '61', commentId: '9001', createdTime: 1_700_000_600, author: commenter, text: 'Great news', reactionsText: '1,2 rb', replies: 3 }),
        commentNode({ postId: '61', commentId: '9002', createdTime: 1_700_003_600, author: pageActor, depth: 1 }),
      ],
    });

    const records = extractGraphRecords({ data: { node: story } }, CONTEXT);
    const comments = recordsOf(GraphRecordKind.COMMENT, records).map((record) => record.comment);

    assert.equal(recordsOf(GraphRecordKind.POST, records)[0].post.metrics.comments, 2);
    assert.deepEqual(comments, [
      {
        id: '9001',
        postId: '61',
        depth: 0,
        createdAt: 1_700_000_600_000,
        author: commenter,
        text: 'Great news',
        mentions: [],
        reactions: 1_200,
        replies: 3,
        capturedAt: CONTEXT.capturedAt,
      },
      {
        id: '9002',
        postId: '61',
        depth: 1,
        createdAt: 1_700_003_600_000,
        author: pageActor,
        text: '',
        mentions: [],
        reactions: 0,
        replies: 0,
        capturedAt: CONTEXT.capturedAt,
      },
    ]);
  });

  it('reads paginated comments that arrive without their story', () => {
    const response = commentPaginationResponse([
      commentNode({ postId: '61', commentId: '9003', createdTime: 1_700_007_200, author: commenter, text: 'Later reply', reactionsText: '5' }),
    ]);

    const comments = recordsOf(GraphRecordKind.COMMENT, extractGraphRecords(response, CONTEXT));

    assert.equal(comments.length, 1);
    assert.equal(comments[0].comment.postId, '61');
    assert.equal(comments[0].comment.reactions, 5);
  });

  it('reads the names of people and pages tagged in a comment', () => {
    const node = commentNode({ postId: '61', commentId: '9004', createdTime: 1_700_000_000, author: commenter, text: 'Rina Saputra look at this, Acme Studio too' });
    node.body.ranges = [
      { offset: 0, length: 12, entity: { __typename: 'User', id: '1' } },
      { offset: 27, length: 11, entity: { __typename: 'Page', id: '2' } },
      { offset: 13, length: 4, entity: { __typename: 'Hashtag' } },
    ];

    const [record] = recordsOf(GraphRecordKind.COMMENT, extractGraphRecords(commentPaginationResponse([node]), CONTEXT));

    assert.deepEqual(record.comment.mentions, ['Rina Saputra', 'Acme Studio']);
  });

  it('accepts only comment ids that name a post and a comment', () => {
    assert.deepEqual(decodeCommentId(btoa('comment:61_9001')), { postId: '61', commentId: '9001' });
    assert.equal(decodeCommentId(btoa('feedback:61')), null);
    assert.equal(decodeCommentId(btoa('comment:abc_9001')), null);
    assert.equal(decodeCommentId('not base64 at all!'), null);
    assert.equal(decodeCommentId(null), null);
  });
});

describe('readJsonPayloads', () => {
  it('strips the XSSI prefix and parses a single document', () => {
    assert.deepEqual(readJsonPayloads('for (;;);{"a":1}'), [{ a: 1 }]);
  });

  it('skips malformed lines in a streamed response', () => {
    assert.deepEqual(readJsonPayloads('{"a":1}\n{broken\n{"b":2}'), [{ a: 1 }, { b: 2 }]);
  });
});
