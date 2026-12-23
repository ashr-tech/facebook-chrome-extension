import { commentPermalink } from '../../shared/facebook/comment-parser.js';
import { h } from '../utils/dom.js';
import { formatDateTime, formatDuration, pluralize } from '../utils/format.js';
import { externalLink, joinWithBullets, personLinks } from './components.js';

const POST_EXCERPT_LENGTH = 90;

export function commentRow(comment, { post, showPost = false }) {
  const delay = post?.createdAt != null ? comment.createdAt - post.createdAt : null;
  const link = commentPermalink(post?.url, comment.id);

  const meta = [
    personLinks([comment.author]),
    formatDateTime(comment.createdAt),
    delay != null && delay >= 0 ? `${formatDuration(delay)} after posting` : null,
    comment.depth > 0 ? 'Reply' : null,
  ];

  const stats = [
    comment.reactions > 0 ? pluralize(comment.reactions, 'reaction') : null,
    comment.replies > 0 ? pluralize(comment.replies, 'reply', 'replies') : null,
    link ? externalLink(link, 'Open comment') : null,
  ];

  return h(
    'li',
    { class: 'comment-row' },
    h('p', { class: 'comment-meta' }, joinWithBullets(meta)),
    h('p', { class: comment.text ? 'comment-text' : 'comment-text is-empty' }, comment.text || 'No text, likely a sticker or photo'),
    showPost && post ? h('p', { class: 'comment-context' }, `On “${postExcerpt(post)}”`) : null,
    stats.some((part) => part != null) ? h('p', { class: 'comment-stats' }, joinWithBullets(stats)) : null,
  );
}

function postExcerpt(post) {
  const text = post.text.replace(/\s+/g, ' ').trim();

  if (!text) {
    return 'a post without text';
  }

  return text.length > POST_EXCERPT_LENGTH ? `${text.slice(0, POST_EXCERPT_LENGTH).trimEnd()}…` : text;
}
