import { commentPermalink } from '../facebook/comment-parser.js';
import { toCsv } from './csv.js';

const POST_TEXT_PREVIEW_LENGTH = 200;

const COLUMNS = Object.freeze([
  { header: 'comment_id', read: ({ comment }) => comment.id },
  { header: 'post_id', read: ({ comment }) => comment.postId },
  { header: 'comment_url', read: ({ comment, post }) => commentPermalink(post?.url, comment.id) },
  { header: 'created_at', read: ({ comment }) => new Date(comment.createdAt).toISOString() },
  { header: 'author_name', read: ({ comment }) => comment.author.name },
  { header: 'author_id', read: ({ comment }) => comment.author.id },
  { header: 'author_url', read: ({ comment }) => comment.author.url },
  { header: 'is_reply', read: ({ comment }) => (comment.depth > 0 ? 1 : 0) },
  { header: 'reactions', read: ({ comment }) => comment.reactions },
  { header: 'replies', read: ({ comment }) => comment.replies },
  { header: 'mentions', read: ({ comment }) => (comment.mentions ?? []).join('; ') },
  { header: 'post_text', read: ({ post }) => post?.text?.slice(0, POST_TEXT_PREVIEW_LENGTH) },
  { header: 'text', read: ({ comment }) => comment.text },
]);

export function commentsToCsv(posts) {
  const rows = posts.flatMap((post) => (post.loadedComments ?? []).map((comment) => ({ comment, post })));

  return toCsv(COLUMNS, rows);
}
