import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { AudienceKind, EntityKind, PostType } from '../src/shared/constants.js';
import { DateRange, Granularity, buildReport } from '../src/shared/analytics/report-builder.js';

const NOW = new Date(2026, 11, 11, 12, 0).getTime();

function at(daysAgo, hour) {
  const date = new Date(NOW);
  date.setDate(date.getDate() - daysAgo);
  date.setHours(hour, 0, 0, 0);

  return date.getTime();
}

function post(id, { daysAgo, hour = 9, type = PostType.PHOTO, reactions = 0, comments = 0, shares = 0, author = 'a1', hashtags = [], breakdown = {} }) {
  return {
    id,
    url: `https://www.facebook.com/posts/${id}`,
    createdAt: at(daysAgo, hour),
    authors: [{ id: author, name: `Author ${author}`, url: null }],
    target: null,
    groupKey: null,
    text: `Post ${id}`,
    hashtags,
    type,
    metrics: { reactions, comments, shares, reactionBreakdown: breakdown },
    capturedAt: NOW,
  };
}

function comment(id, postId, author, createdAt, reactions) {
  return { id, postId, depth: 0, createdAt, author, text: `Comment ${id}`, reactions, replies: 0, capturedAt: NOW };
}

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

const entity = {
  kind: EntityKind.PAGE,
  id: 'p1',
  audience: { kind: AudienceKind.FOLLOWERS, count: 1_000, exact: true, text: '1,000 followers' },
};

const posts = [
  post('1', { daysAgo: 0, hour: 9, reactions: 10, comments: 5, shares: 5, hashtags: ['#launch'], breakdown: { like: 8, love: 2 } }),
  post('2', { daysAgo: 1, hour: 9, reactions: 30, comments: 0, shares: 0, hashtags: ['#launch'], breakdown: { like: 30 } }),
  post('3', { daysAgo: 2, hour: 18, type: PostType.VIDEO, reactions: 2, author: 'a2' }),
  post('4', { daysAgo: 3, hour: 18, type: PostType.VIDEO, reactions: 4, author: 'a2' }),
  post('5', { daysAgo: 40, hour: 7, type: PostType.TEXT, reactions: 100 }),
];

describe('buildReport', () => {
  it('summarizes totals, averages and engagement rate for all collected posts', () => {
    const report = buildReport({ entity, posts, range: DateRange.ALL, now: NOW });

    assert.equal(report.postCount, 5);
    assert.deepEqual(report.totals, { reactions: 146, comments: 5, shares: 5, engagement: 156 });
    assert.equal(report.averages.engagement, 156 / 5);
    assert.equal(report.averages.medianEngagement, 20);
    assert.equal(report.engagementRate, (156 / 5 / 1_000) * 100);
    assert.equal(report.window.days, 41);
    assert.equal(report.window.granularity, Granularity.DAY);
    assert.equal(report.timeline.buckets.length, 41);
    assert.equal(report.postsPerDay, 5 / 41);
    assert.deepEqual(report.topPosts.map((item) => item.id), ['5', '2', '1', '4', '3']);
  });

  it('limits every figure to the selected range', () => {
    const report = buildReport({ entity, posts, range: DateRange.LAST_7_DAYS, now: NOW });

    assert.equal(report.postCount, 4);
    assert.equal(report.window.days, 7);
    assert.equal(report.timeline.buckets.length, 7);
    assert.equal(report.timeline.buckets.at(-1).posts, 1);
    assert.equal(report.timeline.buckets.at(-1).engagement, 20);
    assert.equal(report.postsPerDay, 4 / 7);
  });

  it('builds content, reaction, author and hashtag breakdowns', () => {
    const report = buildReport({ entity, posts, range: DateRange.LAST_7_DAYS, now: NOW });

    assert.deepEqual(report.contentTypes.map((item) => [item.type, item.posts, item.averageEngagement]), [
      [PostType.PHOTO, 2, 25],
      [PostType.VIDEO, 2, 3],
    ]);

    assert.deepEqual(report.reactionMix.items.map((item) => [item.key, item.count]), [['like', 38], ['love', 2]]);
    assert.equal(report.reactionMix.total, 40);
    assert.deepEqual(report.authors.map((author) => [author.id, author.posts]), [['a1', 2], ['a2', 2]]);
    assert.equal(report.uniqueAuthors, 2);
    assert.deepEqual(report.hashtags, [{ tag: '#launch', posts: 2, engagement: 50 }]);
  });

  it('finds the best hour and weekday only when enough posts support them', () => {
    const report = buildReport({ entity, posts, range: DateRange.LAST_7_DAYS, now: NOW });

    assert.equal(report.bestHour.index, 9);
    assert.equal(report.bestHour.averageEngagement, 25);
    assert.equal(report.heatmap.maxPosts, 1);
    assert.equal(report.bestWeekday, null);
  });

  it('picks the most discussed, most reacted and most shared posts', () => {
    const report = buildReport({ entity, posts, range: DateRange.ALL, now: NOW });

    assert.equal(report.highlights.mostDiscussed.id, '1');
    assert.equal(report.highlights.mostReacted.id, '5');
    assert.equal(report.highlights.mostShared.id, '1');
  });

  it('finds the busiest posting hour and reports ties', () => {
    const report = buildReport({ entity, posts, range: DateRange.ALL, now: NOW });

    assert.equal(report.busiestHour.index, 9);
    assert.equal(report.busiestHour.posts, 2);
    assert.equal(report.busiestHour.ties, 1);
    assert.equal(report.busiestWeekday, null);
  });

  it('measures when people comment and who comments most, leaving out the page itself', () => {
    const postedAt = at(0, 9);
    const fan = { id: 'c1', name: 'Fan', url: null };
    const regular = { id: 'c2', name: 'Regular', url: null };

    const comments = [
      comment('k1', '1', fan, postedAt + 30 * MINUTE, 4),
      comment('k2', '1', regular, postedAt + 2 * HOUR, 1),
      comment('k3', '1', fan, postedAt + 2 * HOUR + MINUTE, 0),
      comment('k4', '1', { id: 'p1', name: 'Acme', url: null }, postedAt + 3 * HOUR, 0),
      comment('k5', '5', fan, at(40, 8), 0),
    ];

    const report = buildReport({ entity, posts, comments, range: DateRange.LAST_7_DAYS, now: NOW });
    const activity = report.commentActivity;

    assert.equal(activity.total, 3);
    assert.equal(activity.people, 2);
    assert.equal(activity.peakHour.index, 11);
    assert.equal(activity.peakHour.count, 2);
    assert.equal(activity.medianDelay, 2 * HOUR);
    assert.deepEqual(activity.delays.buckets.slice(0, 2).map((bucket) => bucket.count), [1, 2]);
    assert.equal(report.entityCommentCount, 1);
    assert.deepEqual(report.commenters.map((person) => [person.id, person.comments, person.posts, person.reactions]), [['c1', 2, 1, 4], ['c2', 1, 1, 1]]);
    assert.deepEqual(report.posts.find((item) => item.id === '1').loadedComments.map((item) => item.id), ['k1', 'k2', 'k3', 'k4']);
  });

  it('switches to weekly buckets for long ranges and handles posts without metrics', () => {
    const pending = { ...post('6', { daysAgo: 100 }), metrics: null };
    const report = buildReport({ entity, posts: [...posts, pending], range: DateRange.ALL, now: NOW });

    assert.equal(report.window.granularity, Granularity.WEEK);
    assert.equal(report.postCount, 6);
    assert.equal(report.measuredCount, 5);
    assert.equal(report.totals.engagement, 156);
  });

  it('returns an empty report when nothing was collected', () => {
    const report = buildReport({ entity: null, posts: [], now: NOW });

    assert.equal(report.postCount, 0);
    assert.equal(report.engagementRate, null);
    assert.equal(report.coverage, null);
    assert.equal(report.timeline.buckets.length, 1);
    assert.equal(report.topPosts.length, 0);
  });
});
