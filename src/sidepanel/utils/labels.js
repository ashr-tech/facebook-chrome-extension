import { AudienceKind, AutoScrollStopReason, CommentRunStopReason, EntityKind, PostType } from '../../shared/constants.js';
import { CommentDelay, DateRange, Granularity } from '../../shared/analytics/report-builder.js';
import { formatCount, formatDate, formatFullCount, pluralize } from './format.js';

export const POST_TYPE_LABELS = Object.freeze({
  [PostType.TEXT]: 'Text',
  [PostType.PHOTO]: 'Photo',
  [PostType.ALBUM]: 'Album',
  [PostType.VIDEO]: 'Video',
  [PostType.REEL]: 'Reel',
  [PostType.LINK]: 'Link',
  [PostType.SHARE]: 'Shared post',
  [PostType.EVENT]: 'Event',
  [PostType.POLL]: 'Poll',
  [PostType.OTHER]: 'Other',
});

export const ENTITY_KIND_LABELS = Object.freeze({
  [EntityKind.PAGE]: 'Page',
  [EntityKind.GROUP]: 'Group',
  [EntityKind.PROFILE]: 'Profile',
});

export const RANGE_OPTIONS = Object.freeze([
  { value: DateRange.ALL, label: 'All collected' },
  { value: DateRange.LAST_7_DAYS, label: '7 days' },
  { value: DateRange.LAST_30_DAYS, label: '30 days' },
  { value: DateRange.LAST_90_DAYS, label: '90 days' },
]);

export const STOP_REASON_MESSAGES = Object.freeze({
  [AutoScrollStopReason.TARGET_REACHED]: 'Finished loading the requested posts.',
  [AutoScrollStopReason.END_OF_FEED]: 'Stopped because no new posts appeared. You may have reached the end of the feed.',
  [AutoScrollStopReason.TIMEOUT]: 'Stopped after 10 minutes. Start again to keep loading.',
  [AutoScrollStopReason.STOPPED]: 'Loading stopped.',
  [AutoScrollStopReason.NAVIGATED]: 'Loading stopped because the tab moved to another page.',
});

const COMMENT_RUN_MESSAGES = Object.freeze({
  [CommentRunStopReason.COMPLETED]: (run) => `Loaded comments from ${pluralize(run.postsCompleted, 'post')} • ${pluralize(run.commentsLoaded, 'new comment')}.`,
  [CommentRunStopReason.STOPPED]: (run) => `Stopped loading comments after ${pluralize(run.postsCompleted, 'post')} • ${pluralize(run.commentsLoaded, 'new comment')}.`,
  [CommentRunStopReason.NAVIGATED]: () => 'Stopped loading comments because the tab moved to another page.',
  [CommentRunStopReason.STORAGE_FULL]: () => 'Stopped loading comments because there was too much data to carry between pages. Clear some posts and try again.',
});

export const COMMENT_DELAY_LABELS = Object.freeze({
  [CommentDelay.WITHIN_HOUR]: 'Within 1 hour',
  [CommentDelay.WITHIN_3_HOURS]: '1–3 hours',
  [CommentDelay.WITHIN_12_HOURS]: '3–12 hours',
  [CommentDelay.WITHIN_DAY]: '12–24 hours',
  [CommentDelay.WITHIN_3_DAYS]: '1–3 days',
  [CommentDelay.LATER]: 'Later',
});

const AUDIENCE_NOUNS = Object.freeze({
  [AudienceKind.FOLLOWERS]: ['follower', 'followers'],
  [AudienceKind.MEMBERS]: ['member', 'members'],
  [AudienceKind.FRIENDS]: ['friend', 'friends'],
});

export function audienceNoun(kind, count = 2) {
  const [singular, plural] = AUDIENCE_NOUNS[kind] ?? AUDIENCE_NOUNS[AudienceKind.FOLLOWERS];

  return count === 1 ? singular : plural;
}

export function audienceTitle(kind) {
  const noun = audienceNoun(kind);

  return noun.charAt(0).toUpperCase() + noun.slice(1);
}

export function formatAudience(audience) {
  if (!audience) {
    return null;
  }

  const count = audience.exact ? formatFullCount(audience.count) : `≈ ${formatCount(audience.count)}`;

  return `${count} ${audienceNoun(audience.kind, audience.count)}`;
}

export function commentRunMessage(run) {
  return COMMENT_RUN_MESSAGES[run?.stopReason]?.(run) ?? null;
}

export function periodNoun(granularity) {
  return granularity === Granularity.WEEK ? 'week' : 'day';
}

export function timelineBucketLabel(bucket, granularity) {
  return granularity === Granularity.WEEK ? `Week of ${formatDate(bucket.start)}` : formatDate(bucket.start);
}
