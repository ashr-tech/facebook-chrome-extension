import { isEntityActor } from '../facebook/entity-matching.js';
import { REACTIONS } from '../facebook/reactions.js';
import { DAY_MS, addDays, mondayBasedWeekday, startOfDay, startOfWeek, toDayKey } from '../time.js';
import { analyzeComments } from './comment-insights.js';

export const DateRange = Object.freeze({
  ALL: 'all',
  LAST_7_DAYS: '7d',
  LAST_30_DAYS: '30d',
  LAST_90_DAYS: '90d',
});

export const Granularity = Object.freeze({
  DAY: 'day',
  WEEK: 'week',
});

export const CommentDelay = Object.freeze({
  WITHIN_HOUR: 'within-hour',
  WITHIN_3_HOURS: 'within-3-hours',
  WITHIN_12_HOURS: 'within-12-hours',
  WITHIN_DAY: 'within-day',
  WITHIN_3_DAYS: 'within-3-days',
  LATER: 'later',
});

const HOUR_MS = 60 * 60 * 1000;

const COMMENT_DELAY_LIMITS = Object.freeze([
  { key: CommentDelay.WITHIN_HOUR, limit: HOUR_MS },
  { key: CommentDelay.WITHIN_3_HOURS, limit: 3 * HOUR_MS },
  { key: CommentDelay.WITHIN_12_HOURS, limit: 12 * HOUR_MS },
  { key: CommentDelay.WITHIN_DAY, limit: DAY_MS },
  { key: CommentDelay.WITHIN_3_DAYS, limit: 3 * DAY_MS },
  { key: CommentDelay.LATER, limit: Infinity },
]);

const RANGE_DAYS = Object.freeze({
  [DateRange.LAST_7_DAYS]: 7,
  [DateRange.LAST_30_DAYS]: 30,
  [DateRange.LAST_90_DAYS]: 90,
});

const MAX_DAILY_BUCKETS = 62;
const MIN_POSTS_FOR_BEST_SLOT = 2;
const MIN_COUNT_FOR_PEAK_SLOT = 2;
const TOP_POSTS_LIMIT = 10;
const TOP_HASHTAGS_LIMIT = 12;
const WEEKDAYS = 7;
const HOURS = 24;

export function engagementOf(post) {
  const metrics = post.metrics;

  return metrics ? metrics.reactions + metrics.comments + metrics.shares : 0;
}

export function buildReport({ entity, posts, comments = [], range = DateRange.ALL, now = Date.now() }) {
  const window = resolveWindow(posts, range, now);
  const commentsByPost = groupCommentsByPost(comments);

  const inRange = (range === DateRange.ALL ? posts : posts.filter((post) => isInWindow(post, window)))
    .map((post) => ({ ...post, engagement: engagementOf(post), loadedComments: commentsByPost.get(post.id) ?? [] }))
    .sort(byNewestFirst);

  const measured = inRange.filter((post) => post.metrics);
  const dated = inRange.filter((post) => post.createdAt != null);
  const loadedComments = inRange.flatMap((post) => post.loadedComments);
  const audienceComments = loadedComments.filter((comment) => !isEntityActor(comment.author, entity));

  const totals = sumMetrics(measured);
  const averages = averageMetrics(totals, measured);
  const audience = entity?.audience?.count ?? null;
  const hourly = buildPostSlots(dated, HOURS, (post) => new Date(post.createdAt).getHours());
  const weekdays = buildPostSlots(dated, WEEKDAYS, (post) => mondayBasedWeekday(post.createdAt));

  return {
    range,
    window,
    coverage: buildCoverage(dated),
    postCount: inRange.length,
    measuredCount: measured.length,
    totals,
    averages,
    engagementRate: audience > 0 && measured.length > 0 ? (averages.engagement / audience) * 100 : null,
    postsPerDay: dated.length > 0 ? dated.length / window.days : 0,
    timeline: buildTimeline(dated, window),
    heatmap: buildPostHeatmap(dated),
    hourly,
    weekdays,
    bestHour: pickBestSlot(hourly),
    bestWeekday: pickBestSlot(weekdays),
    busiestHour: pickPeakSlot(hourly, (slot) => slot.posts),
    busiestWeekday: pickPeakSlot(weekdays, (slot) => slot.posts),
    highlights: buildHighlights(measured),
    contentTypes: buildContentTypes(inRange),
    reactionMix: buildReactionMix(measured),
    topPosts: [...measured].sort(byEngagement).slice(0, TOP_POSTS_LIMIT),
    authors: buildAuthors(inRange),
    uniqueAuthors: new Set(inRange.map((post) => post.authors[0]?.id).filter(Boolean)).size,
    commentActivity: buildCommentActivity(audienceComments, inRange),
    commentInsights: analyzeComments(audienceComments),
    commenters: buildCommenters(audienceComments),
    loadedCommentCount: loadedComments.length,
    entityCommentCount: loadedComments.length - audienceComments.length,
    hashtags: buildHashtags(inRange),
    posts: inRange,
  };
}

function resolveWindow(posts, range, now) {
  const today = startOfDay(now);

  if (RANGE_DAYS[range]) {
    const days = RANGE_DAYS[range];

    return { start: addDays(today, -(days - 1)), end: now, days, granularity: granularityFor(days) };
  }

  const timestamps = posts.map((post) => post.createdAt).filter((value) => value != null);
  const start = timestamps.length > 0 ? startOfDay(Math.min(...timestamps)) : today;
  const days = Math.max(1, Math.round((today - start) / DAY_MS) + 1);

  return { start, end: now, days, granularity: granularityFor(days) };
}

function granularityFor(days) {
  return days <= MAX_DAILY_BUCKETS ? Granularity.DAY : Granularity.WEEK;
}

function isInWindow(post, window) {
  return post.createdAt != null && post.createdAt >= window.start && post.createdAt <= window.end;
}

function groupCommentsByPost(comments) {
  const groups = new Map();

  for (const comment of comments) {
    const group = groups.get(comment.postId) ?? [];
    group.push(comment);
    groups.set(comment.postId, group);
  }

  for (const group of groups.values()) {
    group.sort((left, right) => left.createdAt - right.createdAt);
  }

  return groups;
}

function sumMetrics(posts) {
  return posts.reduce(
    (totals, post) => ({
      reactions: totals.reactions + post.metrics.reactions,
      comments: totals.comments + post.metrics.comments,
      shares: totals.shares + post.metrics.shares,
      engagement: totals.engagement + post.engagement,
    }),
    { reactions: 0, comments: 0, shares: 0, engagement: 0 },
  );
}

function averageMetrics(totals, posts) {
  const count = posts.length;

  if (count === 0) {
    return { reactions: 0, comments: 0, shares: 0, engagement: 0, medianEngagement: 0 };
  }

  return {
    reactions: totals.reactions / count,
    comments: totals.comments / count,
    shares: totals.shares / count,
    engagement: totals.engagement / count,
    medianEngagement: median(posts.map((post) => post.engagement)),
  };
}

function buildCoverage(datedPosts) {
  if (datedPosts.length === 0) {
    return null;
  }

  const timestamps = datedPosts.map((post) => post.createdAt);

  return { oldest: Math.min(...timestamps), newest: Math.max(...timestamps) };
}

function buildTimeline(datedPosts, window) {
  const isWeekly = window.granularity === Granularity.WEEK;
  const bucketStartOf = isWeekly ? startOfWeek : startOfDay;
  const step = isWeekly ? 7 : 1;
  const buckets = new Map();

  for (let cursor = bucketStartOf(window.start); cursor <= window.end; cursor = addDays(cursor, step)) {
    buckets.set(toDayKey(cursor), { start: cursor, posts: 0, engagement: 0 });
  }

  for (const post of datedPosts) {
    const bucket = buckets.get(toDayKey(bucketStartOf(post.createdAt)));

    if (bucket) {
      bucket.posts += 1;
      bucket.engagement += post.engagement;
    }
  }

  return { granularity: window.granularity, buckets: [...buckets.values()] };
}

function buildPostHeatmap(datedPosts) {
  const cells = buildWeekHourGrid(datedPosts, (post) => post.createdAt, () => ({ posts: 0, engagement: 0 }), (cell, post) => {
    cell.posts += 1;
    cell.engagement += post.engagement;
  });

  return { cells, maxPosts: Math.max(0, ...cells.flat().map((cell) => cell.posts)) };
}

function buildWeekHourGrid(items, timestampOf, createCell, addToCell) {
  const cells = Array.from({ length: WEEKDAYS }, () => Array.from({ length: HOURS }, createCell));

  for (const item of items) {
    const timestamp = timestampOf(item);

    addToCell(cells[mondayBasedWeekday(timestamp)][new Date(timestamp).getHours()], item);
  }

  return cells;
}

function buildPostSlots(datedPosts, size, slotOf) {
  const slots = Array.from({ length: size }, (_, index) => ({ index, posts: 0, measured: 0, engagement: 0, averageEngagement: 0 }));

  for (const post of datedPosts) {
    const slot = slots[slotOf(post)];
    slot.posts += 1;

    if (post.metrics) {
      slot.measured += 1;
      slot.engagement += post.engagement;
    }
  }

  for (const slot of slots) {
    slot.averageEngagement = slot.measured > 0 ? slot.engagement / slot.measured : 0;
  }

  return slots;
}

function buildCountSlots(items, size, slotOf) {
  const slots = Array.from({ length: size }, (_, index) => ({ index, count: 0 }));

  for (const item of items) {
    slots[slotOf(item)].count += 1;
  }

  return slots;
}

function pickBestSlot(slots) {
  const candidates = slots.filter((slot) => slot.measured >= MIN_POSTS_FOR_BEST_SLOT);

  if (candidates.length < 2) {
    return null;
  }

  return candidates.reduce((best, slot) => (slot.averageEngagement > best.averageEngagement ? slot : best));
}

function pickPeakSlot(slots, valueOf) {
  const peakValue = Math.max(0, ...slots.map(valueOf));

  if (peakValue < MIN_COUNT_FOR_PEAK_SLOT) {
    return null;
  }

  const peaks = slots.filter((slot) => valueOf(slot) === peakValue);

  return { ...peaks[0], ties: peaks.length - 1 };
}

function buildHighlights(measuredPosts) {
  return {
    mostDiscussed: topPostBy(measuredPosts, (post) => post.metrics.comments),
    mostReacted: topPostBy(measuredPosts, (post) => post.metrics.reactions),
    mostShared: topPostBy(measuredPosts, (post) => post.metrics.shares),
  };
}

function topPostBy(posts, valueOf) {
  let best = null;

  for (const post of posts) {
    if (valueOf(post) > 0 && (!best || valueOf(post) > valueOf(best))) {
      best = post;
    }
  }

  return best;
}

function buildContentTypes(posts) {
  const types = new Map();

  for (const post of posts) {
    const entry = types.get(post.type) ?? { type: post.type, posts: 0, measured: 0, engagement: 0 };
    entry.posts += 1;

    if (post.metrics) {
      entry.measured += 1;
      entry.engagement += post.engagement;
    }

    types.set(post.type, entry);
  }

  return [...types.values()]
    .map((entry) => ({ ...entry, averageEngagement: entry.measured > 0 ? entry.engagement / entry.measured : 0 }))
    .sort((left, right) => right.posts - left.posts || right.engagement - left.engagement);
}

function buildReactionMix(measuredPosts) {
  const counts = new Map();

  for (const post of measuredPosts) {
    for (const [key, count] of Object.entries(post.metrics.reactionBreakdown ?? {})) {
      counts.set(key, (counts.get(key) ?? 0) + count);
    }
  }

  const total = [...counts.values()].reduce((sum, count) => sum + count, 0);

  const items = REACTIONS
    .filter((reaction) => counts.get(reaction.key) > 0)
    .map((reaction) => ({ key: reaction.key, count: counts.get(reaction.key), share: counts.get(reaction.key) / total }))
    .sort((left, right) => right.count - left.count);

  return { total, items };
}

function buildAuthors(posts) {
  const authors = new Map();

  for (const post of posts) {
    const author = post.authors[0];

    if (!author) {
      continue;
    }

    const entry = authors.get(author.id) ?? { id: author.id, name: author.name, url: author.url, posts: 0, measured: 0, engagement: 0 };
    entry.posts += 1;

    if (post.metrics) {
      entry.measured += 1;
      entry.engagement += post.engagement;
    }

    authors.set(author.id, entry);
  }

  return [...authors.values()]
    .map((entry) => ({ ...entry, averageEngagement: entry.measured > 0 ? entry.engagement / entry.measured : 0 }))
    .sort((left, right) => right.posts - left.posts || right.engagement - left.engagement);
}

function buildCommentActivity(comments, posts) {
  const postTimes = new Map(posts.map((post) => [post.id, post.createdAt]));
  const hourly = buildCountSlots(comments, HOURS, (comment) => new Date(comment.createdAt).getHours());
  const weekdays = buildCountSlots(comments, WEEKDAYS, (comment) => mondayBasedWeekday(comment.createdAt));

  const cells = buildWeekHourGrid(comments, (comment) => comment.createdAt, () => ({ comments: 0 }), (cell) => {
    cell.comments += 1;
  });

  const delays = comments
    .map((comment) => comment.createdAt - (postTimes.get(comment.postId) ?? Number.NaN))
    .filter((delay) => delay >= 0);

  return {
    total: comments.length,
    people: new Set(comments.map((comment) => comment.author.id)).size,
    hourly,
    weekdays,
    heatmap: { cells, maxComments: Math.max(0, ...cells.flat().map((cell) => cell.comments)) },
    peakHour: pickPeakSlot(hourly, (slot) => slot.count),
    peakWeekday: pickPeakSlot(weekdays, (slot) => slot.count),
    medianDelay: delays.length > 0 ? median(delays) : null,
    delays: buildDelayBuckets(delays),
  };
}

function buildDelayBuckets(delays) {
  const buckets = COMMENT_DELAY_LIMITS.map(({ key }) => ({ key, count: 0 }));

  for (const delay of delays) {
    buckets[COMMENT_DELAY_LIMITS.findIndex(({ limit }) => delay < limit)].count += 1;
  }

  return { total: delays.length, buckets };
}

function buildCommenters(comments) {
  const people = new Map();

  for (const comment of comments) {
    const { author } = comment;
    const entry = people.get(author.id) ?? { id: author.id, name: author.name, url: author.url, comments: 0, reactions: 0, postIds: new Set(), lastCommentAt: 0 };

    entry.comments += 1;
    entry.reactions += comment.reactions;
    entry.postIds.add(comment.postId);
    entry.lastCommentAt = Math.max(entry.lastCommentAt, comment.createdAt);

    people.set(author.id, entry);
  }

  return [...people.values()]
    .map(({ postIds, ...entry }) => ({ ...entry, posts: postIds.size }))
    .sort((left, right) => right.comments - left.comments || right.reactions - left.reactions);
}

function buildHashtags(posts) {
  const tags = new Map();

  for (const post of posts) {
    for (const tag of post.hashtags ?? []) {
      const entry = tags.get(tag) ?? { tag, posts: 0, engagement: 0 };
      entry.posts += 1;
      entry.engagement += post.engagement;
      tags.set(tag, entry);
    }
  }

  return [...tags.values()]
    .sort((left, right) => right.posts - left.posts || right.engagement - left.engagement)
    .slice(0, TOP_HASHTAGS_LIMIT);
}

function median(values) {
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);

  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
}

function byNewestFirst(left, right) {
  return (right.createdAt ?? 0) - (left.createdAt ?? 0);
}

function byEngagement(left, right) {
  return right.engagement - left.engagement || (right.createdAt ?? 0) - (left.createdAt ?? 0);
}
