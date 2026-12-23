export const MAX_COMMENTS_PER_POST = 500;

const PFBID_SEGMENT = /^pfbid[0-9A-Za-z]+$/;
const NUMERIC_SEGMENT = /^\d{6,}$/;

export function selectCommentTargets(posts, comments, limit) {
  const loaded = countCommentsByPost(comments);

  return posts
    .filter((post) => post.url && post.metrics?.comments > 0 && post.commentsCollectedAt == null)
    .filter((post) => (loaded.get(post.id) ?? 0) < Math.min(post.metrics.comments, MAX_COMMENTS_PER_POST))
    .sort((left, right) => right.metrics.comments - left.metrics.comments)
    .slice(0, limit)
    .map((post) => ({
      postId: post.id,
      url: post.url,
      comments: post.metrics.comments,
      tokens: targetTokens(post),
    }));
}

export function urlMatchesTarget(url, target) {
  return typeof url === 'string' && target.tokens.some((token) => url.includes(token));
}

export function withHost(url, host) {
  const parsed = new URL(url);
  parsed.host = host;

  return parsed.toString();
}

function targetTokens(post) {
  const parsed = new URL(post.url);
  const candidates = [...parsed.pathname.split('/'), ...parsed.searchParams.values()];
  const tokens = candidates.filter((value) => PFBID_SEGMENT.test(value) || NUMERIC_SEGMENT.test(value));

  return [...new Set([post.id, ...tokens])];
}

function countCommentsByPost(comments) {
  const counts = new Map();

  for (const comment of comments) {
    counts.set(comment.postId, (counts.get(comment.postId) ?? 0) + 1);
  }

  return counts;
}
