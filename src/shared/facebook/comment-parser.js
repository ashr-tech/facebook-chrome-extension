import { parseCompactCount } from './count-parser.js';

const COMMENT_ID_PREFIX = 'comment:';
const NUMERIC_ID = /^\d+$/;
const MAX_TEXT_LENGTH = 300;

export function isCommentNode(node) {
  return typeof node.created_time === 'number'
    && node.author?.id != null
    && decodeCommentId(node.id) !== null;
}

export function parseComment(node, { locale, capturedAt }) {
  const { postId, commentId } = decodeCommentId(node.id);
  const text = node.body?.text ?? node.preferred_body?.text;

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
    text: typeof text === 'string' ? text.slice(0, MAX_TEXT_LENGTH) : '',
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

function readReactionCount(reactors, locale) {
  if (typeof reactors?.count === 'number') {
    return reactors.count;
  }

  return parseCompactCount(reactors?.count_reduced, locale)?.value ?? 0;
}
