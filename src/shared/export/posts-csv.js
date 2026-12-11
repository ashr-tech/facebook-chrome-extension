import { REACTIONS } from '../facebook/reactions.js';

const FORMULA_TRIGGER = /^[=+\-@\t\r]/;
const NEEDS_QUOTES = /[",\r\n]/;

const COLUMNS = Object.freeze([
  { header: 'post_id', read: (post) => post.id },
  { header: 'url', read: (post) => post.url },
  { header: 'created_at', read: (post) => (post.createdAt ? new Date(post.createdAt).toISOString() : null) },
  { header: 'author_name', read: (post) => post.authors[0]?.name },
  { header: 'author_id', read: (post) => post.authors[0]?.id },
  { header: 'author_url', read: (post) => post.authors[0]?.url },
  { header: 'type', read: (post) => post.type },
  { header: 'reactions', read: (post) => post.metrics?.reactions },
  { header: 'comments', read: (post) => post.metrics?.comments },
  { header: 'shares', read: (post) => post.metrics?.shares },
  { header: 'engagement', read: (post) => (post.metrics ? post.engagement : null) },
  { header: 'comments_loaded', read: (post) => post.loadedComments?.length ?? 0 },
  ...REACTIONS.map((reaction) => ({
    header: `reactions_${reaction.key}`,
    read: (post) => post.metrics?.reactionBreakdown?.[reaction.key] ?? (post.metrics ? 0 : null),
  })),
  { header: 'hashtags', read: (post) => post.hashtags.join(' ') },
  { header: 'text', read: (post) => post.text },
]);

export function postsToCsv(posts) {
  const header = COLUMNS.map((column) => column.header).join(',');
  const rows = posts.map((post) => COLUMNS.map((column) => toCell(column.read(post))).join(','));

  return [header, ...rows].join('\r\n');
}

function toCell(value) {
  if (value == null) {
    return '';
  }

  if (typeof value === 'number') {
    return String(value);
  }

  const text = FORMULA_TRIGGER.test(value) ? `'${value}` : String(value);

  return NEEDS_QUOTES.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
