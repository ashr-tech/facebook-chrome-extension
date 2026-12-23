import { parseCompactCount } from './count-parser.js';

const COMMENT_ID_PREFIX = 'comment:';
const COMMENT_ID_PARAM = 'comment_id';
const NUMERIC_ID = /^\d+$/;
const MAX_TEXT_LENGTH = 300;
const MAX_MENTIONS = 10;
const MENTION_TYPES = new Set(['User', 'Page']);

export function isCommentNode(node) {
  return typeof node.created_time === 'number'
    && node.author?.id != null
    && decodeCommentId(node.id) !== null;
}

export function parseComment(node, { locale, capturedAt }) {
  const { postId, commentId } = decodeCommentId(node.id);
  const body = typeof node.body?.text === 'string' ? node.body : node.preferred_body;
  const text = typeof body?.text === 'string' ? body.text : '';

  return {
    id: node.legacy_fbid != null ? String(node.legacy_fbid) : commentId,
    postId,
    depth: typeof node.depth === 'number' ? node.depth : 0,
    createdAt: node.created_time * 1000,
    author: {
      id: String(node.author.id),
      name: node.author.name ?? '',
      url: node.author.url ?? null,
    },
    text: text.slice(0, MAX_TEXT_LENGTH),
    mentions: readMentions(text, body?.ranges),
    reactions: readReactionCount(node.feedback?.reactors, locale),
    replies: typeof node.feedback?.total_reply_count === 'number' ? node.feedback.total_reply_count : 0,
    capturedAt,
  };
}

export function decodeCommentId(id) {
  if (typeof id !== 'string') {
    return null;
  }

  let decoded;

  try {
    decoded = atob(id);
  } catch {
    return null;
  }

  if (!decoded.startsWith(COMMENT_ID_PREFIX)) {
    return null;
  }

  const [postId, commentId] = decoded.slice(COMMENT_ID_PREFIX.length).split('_');

  return NUMERIC_ID.test(postId) && NUMERIC_ID.test(commentId) ? { postId, commentId } : null;
}

export function commentPermalink(postUrl, commentId) {
  if (!postUrl) {
    return null;
  }

  const url = new URL(postUrl);
  url.searchParams.set(COMMENT_ID_PARAM, commentId);

  return url.toString();
}

function readMentions(text, ranges) {
  if (!Array.isArray(ranges)) {
    return [];
  }

  return ranges
    .filter((range) => MENTION_TYPES.has(range?.entity?.__typename) && Number.isInteger(range.offset) && Number.isInteger(range.length))
    .map((range) => text.slice(range.offset, range.offset + range.length).trim())
    .filter(Boolean)
    .slice(0, MAX_MENTIONS);
}

function readReactionCount(reactors, locale) {
  if (typeof reactors?.count === 'number') {
    return reactors.count;
  }

  return parseCompactCount(reactors?.count_reduced, locale)?.value ?? 0;
}
