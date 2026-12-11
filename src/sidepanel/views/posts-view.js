import { h } from '../utils/dom.js';
import { formatCount } from '../utils/format.js';
import { POST_TYPE_LABELS } from '../utils/labels.js';
import { emptyState } from './components.js';
import { postRow } from './post-row.js';

export const POSTS_PAGE_SIZE = 30;
export const ALL_TYPES = 'all';

export const PostSort = Object.freeze({
  ENGAGEMENT: 'engagement',
  NEWEST: 'newest',
  REACTIONS: 'reactions',
  COMMENTS: 'comments',
  SHARES: 'shares',
});

const SORT_OPTIONS = Object.freeze([
  { value: PostSort.ENGAGEMENT, label: 'Most engagement' },
  { value: PostSort.NEWEST, label: 'Newest first' },
  { value: PostSort.REACTIONS, label: 'Most reactions' },
  { value: PostSort.COMMENTS, label: 'Most comments' },
  { value: PostSort.SHARES, label: 'Most shares' },
]);

const SORTERS = Object.freeze({
  [PostSort.ENGAGEMENT]: (left, right) => right.engagement - left.engagement,
  [PostSort.NEWEST]: (left, right) => (right.createdAt ?? 0) - (left.createdAt ?? 0),
  [PostSort.REACTIONS]: (left, right) => (right.metrics?.reactions ?? 0) - (left.metrics?.reactions ?? 0),
  [PostSort.COMMENTS]: (left, right) => (right.metrics?.comments ?? 0) - (left.metrics?.comments ?? 0),
  [PostSort.SHARES]: (left, right) => (right.metrics?.shares ?? 0) - (left.metrics?.shares ?? 0),
});

export function postsView({ report, entity, query, onQueryChange }) {
  if (report.postCount === 0) {
    return [emptyState({ title: 'No posts yet', body: 'Posts appear here as they load on the page.' })];
  }

  const matching = filterPosts(report.posts, query).sort(SORTERS[query.sort] ?? SORTERS[PostSort.ENGAGEMENT]);
  const visible = matching.slice(0, query.limit);
  const typesPresent = [...new Set(report.posts.map((post) => post.type))];

  return [
    h(
      'div',
      { class: 'toolbar', role: 'search' },
      h('input', {
        class: 'search',
        type: 'search',
        placeholder: 'Search text, author or hashtag',
        'aria-label': 'Search posts',
        value: query.search,
        dataset: { focusKey: 'posts-search' },
        onInput: (event) => onQueryChange({ search: event.target.value, limit: POSTS_PAGE_SIZE }),
      }),
      selectControl({
        label: 'Filter by format',
        focusKey: 'posts-type',
        value: query.type,
        options: [{ value: ALL_TYPES, label: 'All formats' }, ...typesPresent.map((type) => ({ value: type, label: POST_TYPE_LABELS[type] ?? type }))],
        onChange: (type) => onQueryChange({ type, limit: POSTS_PAGE_SIZE }),
      }),
      selectControl({
        label: 'Sort posts',
        focusKey: 'posts-sort',
        value: query.sort,
        options: SORT_OPTIONS,
        onChange: (sort) => onQueryChange({ sort, limit: POSTS_PAGE_SIZE }),
      }),
    ),
    h('p', { class: 'muted', role: 'status' }, `Showing ${formatCount(visible.length)} of ${formatCount(matching.length)} matching posts`),
    visible.length > 0
      ? h('ul', { class: 'post-list card' }, visible.map((post) => postRow(post, {
        entity,
        scope: 'posts',
        averageEngagement: report.averages.engagement,
      })))
      : emptyState({ title: 'No matching posts', body: 'Try a different search or format.' }),
    matching.length > visible.length
      ? h(
        'button',
        {
          type: 'button',
          class: 'button',
          dataset: { focusKey: 'posts-more' },
          onClick: () => onQueryChange({ limit: query.limit + POSTS_PAGE_SIZE }),
        },
        `Show ${formatCount(Math.min(POSTS_PAGE_SIZE, matching.length - visible.length))} more`,
      )
      : null,
  ];
}

function filterPosts(posts, query) {
  const needle = query.search.trim().toLowerCase();

  return posts.filter((post) => {
    if (query.type !== ALL_TYPES && post.type !== query.type) {
      return false;
    }

    if (!needle) {
      return true;
    }

    const haystack = [post.text, post.authors[0]?.name ?? '', post.hashtags.join(' ')].join(' ').toLowerCase();

    return haystack.includes(needle);
  });
}

function selectControl({ label, focusKey, value, options, onChange }) {
  return h(
    'select',
    { class: 'select', 'aria-label': label, dataset: { focusKey }, onChange: (event) => onChange(event.target.value) },
    options.map((option) => h('option', { value: option.value, selected: option.value === value }, option.label)),
  );
}
