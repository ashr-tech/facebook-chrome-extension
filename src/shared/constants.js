export const GRAPHQL_RESPONSE_EVENT = 'fba:graphql-response';

export const GRAPHQL_MARKERS = Object.freeze([
  '"post_id"',
  '"profile_header_renderer"',
  '"group_member_profiles"',
  '"comet_ufi_summary_and_actions_renderer"',
  '"__typename":"Comment"',
]);

export const FACEBOOK_HOSTS = Object.freeze(['www.facebook.com', 'web.facebook.com']);

export const FACEBOOK_URL_PATTERNS = Object.freeze(FACEBOOK_HOSTS.map((host) => `https://${host}/*`));

export const PANEL_PORT_NAME = 'fba/panel';

export const AUTO_SCROLL_BATCH_SIZES = Object.freeze([25, 50, 100, 250]);

export const COMMENT_RUN_POST_COUNTS = Object.freeze([5, 10, 25, 50]);

export const MessageType = Object.freeze({
  GET_TAB_STATE: 'fba/get-tab-state',
  TAB_STATE_CHANGED: 'fba/tab-state-changed',
  START_AUTO_SCROLL: 'fba/start-auto-scroll',
  STOP_AUTO_SCROLL: 'fba/stop-auto-scroll',
  RESET_COLLECTION: 'fba/reset-collection',
  RECORD_ENTITY: 'fba/record-entity',
  START_COMMENT_RUN: 'fba/start-comment-run',
  STOP_COMMENT_RUN: 'fba/stop-comment-run',
  BEGIN_COMMENT_RUN: 'fba/begin-comment-run',
  CLAIM_COMMENT_TASK: 'fba/claim-comment-task',
  FINISH_COMMENT_TASK: 'fba/finish-comment-task',
  CANCEL_COMMENT_TASK: 'fba/cancel-comment-task',
});

export const RouteKind = Object.freeze({
  GROUP: 'group',
  PROFILE: 'profile',
  NONE: 'none',
});

export const EntityKind = Object.freeze({
  PAGE: 'page',
  GROUP: 'group',
  PROFILE: 'profile',
});

export const AudienceKind = Object.freeze({
  FOLLOWERS: 'followers',
  MEMBERS: 'members',
  FRIENDS: 'friends',
});

export const PostType = Object.freeze({
  TEXT: 'text',
  PHOTO: 'photo',
  ALBUM: 'album',
  VIDEO: 'video',
  REEL: 'reel',
  LINK: 'link',
  SHARE: 'share',
  EVENT: 'event',
  POLL: 'poll',
  OTHER: 'other',
});

export const CommentRunStatus = Object.freeze({
  RUNNING: 'running',
  RETURNING: 'returning',
  FINISHED: 'finished',
});

export const CommentRunStopReason = Object.freeze({
  COMPLETED: 'completed',
  STOPPED: 'stopped',
  NAVIGATED: 'navigated',
  STORAGE_FULL: 'storage-full',
});

export const AutoScrollStopReason = Object.freeze({
  TARGET_REACHED: 'target-reached',
  END_OF_FEED: 'end-of-feed',
  TIMEOUT: 'timeout',
  STOPPED: 'stopped',
  NAVIGATED: 'navigated',
});
