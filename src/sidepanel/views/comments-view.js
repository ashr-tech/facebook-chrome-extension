import { isQuestion } from '../../shared/analytics/comment-insights.js';
import { barList } from '../charts/bar-list.js';
import { chartCard } from '../charts/chart-card.js';
import { dataTable } from '../charts/data-table.js';
import { h } from '../utils/dom.js';
import { formatAverage, formatCount, formatPercent, pluralize } from '../utils/format.js';
import { commentRow } from './comment-row.js';
import { card, emptyState, sectionHeading, selectControl, statGrid, statTile } from './components.js';

export const COMMENTS_PAGE_SIZE = 30;

export const CommentFilter = Object.freeze({
  ALL: 'all',
  QUESTIONS: 'questions',
  TOP_LEVEL: 'top-level',
  REPLIES: 'replies',
});

export const CommentSort = Object.freeze({
  REACTIONS: 'reactions',
  NEWEST: 'newest',
  OLDEST: 'oldest',
});

const FILTER_OPTIONS = Object.freeze([
  { value: CommentFilter.ALL, label: 'All comments' },
  { value: CommentFilter.QUESTIONS, label: 'Questions' },
  { value: CommentFilter.TOP_LEVEL, label: 'Comments only' },
  { value: CommentFilter.REPLIES, label: 'Replies only' },
]);

const SORT_OPTIONS = Object.freeze([
  { value: CommentSort.REACTIONS, label: 'Most reactions' },
  { value: CommentSort.NEWEST, label: 'Newest first' },
  { value: CommentSort.OLDEST, label: 'Oldest first' },
]);

const FILTERS = Object.freeze({
  [CommentFilter.ALL]: () => true,
  [CommentFilter.QUESTIONS]: isQuestion,
  [CommentFilter.TOP_LEVEL]: (comment) => comment.depth === 0,
  [CommentFilter.REPLIES]: (comment) => comment.depth > 0,
});

const SORTERS = Object.freeze({
  [CommentSort.REACTIONS]: (left, right) => right.reactions - left.reactions || right.replies - left.replies || right.createdAt - left.createdAt,
  [CommentSort.NEWEST]: (left, right) => right.createdAt - left.createdAt,
  [CommentSort.OLDEST]: (left, right) => left.createdAt - right.createdAt,
});

const FIRST_SUPPLEMENTARY_CODE_POINT = 0x10000;
const EMOJI_PRESENTATION = String.fromCodePoint(0xfe0f);

export function commentsView({ report, query, onQueryChange, onExport }) {
  if (report.loadedCommentCount === 0) {
    return [
      emptyState({
        title: 'No comments loaded yet',
        body: 'Use Load comments above to open the most-discussed posts and collect their comments. Comments you open on Facebook are picked up too.',
      }),
    ];
  }

  const insights = report.commentInsights;
  const postsById = new Map(report.posts.map((post) => [post.id, post]));
  const share = (count) => (insights.total > 0 ? formatPercent((count / insights.total) * 100) : '–');

  return [
    statGrid(
      statTile({ value: formatCount(report.loadedCommentCount), label: 'Comments loaded', note: `Of ${formatCount(report.totals.comments)} on Facebook` }),
      statTile({ value: formatCount(report.commentActivity.people), label: 'People commenting' }),
      statTile({ value: formatCount(insights.questions), label: 'Questions', note: `${share(insights.questions)} of comments` }),
      statTile({ value: share(insights.replies), label: 'Replies', note: pluralize(insights.replies, 'reply', 'replies') }),
      statTile({ value: formatAverage(insights.averageWords), label: 'Words per comment' }),
      insights.tagging > 0 ? statTile({ value: formatCount(insights.tagging), label: 'Tag someone', note: `${share(insights.tagging)} of comments` }) : null,
    ),
    insights.topComments.length > 0
      ? commentListCard({ title: 'Most liked comments', subtitle: 'Comments with the most reactions and replies', comments: insights.topComments, postsById })
      : null,
    insights.words.length > 0 ? wordsCard(insights.words) : null,
    insights.emoji.length > 0 ? emojiCard(insights.emoji) : null,
    insights.topQuestions.length > 0
      ? commentListCard({ title: 'Questions people ask', subtitle: 'Comments that ask something, most liked first', comments: insights.topQuestions, postsById })
      : null,
    sectionHeading('All comments'),
    allComments({ report, postsById, query, onQueryChange, onExport }),
  ];
}

function commentListCard({ title, subtitle, comments, postsById }) {
  return card(
    { title, subtitle },
    h('ul', { class: 'comment-list' }, comments.map((comment) => commentRow(comment, { post: postsById.get(comment.postId), showPost: true }))),
  );
}

function wordsCard(words) {
  return chartCard({
    id: 'comment-words',
    title: 'Common words',
    subtitle: 'Words found in the most comments, leaving out filler words and tagged names',
    renderChart: () => barList({
      ariaLabel: 'Common words in comments',
      items: words.map((entry) => ({
        label: entry.term,
        value: entry.comments,
        valueText: formatCount(entry.comments),
        tooltip: {
          value: pluralize(entry.comments, 'comment'),
          label: entry.term,
          details: [`Used ${pluralize(entry.count, 'time')}`],
        },
      })),
    }),
    renderTable: () => dataTable({
      caption: 'Common words in comments',
      columns: [{ label: 'Word' }, { label: 'Comments', numeric: true }, { label: 'Uses', numeric: true }],
      rows: words.map((entry) => [entry.term, formatCount(entry.comments), formatCount(entry.count)]),
    }),
  });
}

function emojiCard(emoji) {
  return chartCard({
    id: 'comment-emoji',
    title: 'Emoji people use',
    subtitle: 'Emoji found in the most comments',
    renderChart: () => barList({
      ariaLabel: 'Emoji in comments',
      items: emoji.map((entry) => ({
        label: displayEmoji(entry.term),
        value: entry.comments,
        valueText: formatCount(entry.comments),
        tooltip: {
          value: pluralize(entry.comments, 'comment'),
          label: displayEmoji(entry.term),
          details: [`Used ${pluralize(entry.count, 'time')}`],
        },
      })),
    }),
    renderTable: () => dataTable({
      caption: 'Emoji in comments',
      columns: [{ label: 'Emoji' }, { label: 'Comments', numeric: true }, { label: 'Uses', numeric: true }],
      rows: emoji.map((entry) => [displayEmoji(entry.term), formatCount(entry.comments), formatCount(entry.count)]),
    }),
  });
}

function allComments({ report, postsById, query, onQueryChange, onExport }) {
  const comments = report.posts.flatMap((post) => post.loadedComments);
  const matching = filterComments(comments, postsById, query).sort(SORTERS[query.sort] ?? SORTERS[CommentSort.REACTIONS]);
  const visible = matching.slice(0, query.limit);

  return [
    h(
      'div',
      { class: 'toolbar', role: 'search' },
      h('input', {
        class: 'search',
        type: 'search',
        placeholder: 'Search comments or names',
        'aria-label': 'Search comments',
        value: query.search,
        dataset: { focusKey: 'comments-search' },
        onInput: (event) => onQueryChange({ search: event.target.value, limit: COMMENTS_PAGE_SIZE }),
      }),
      selectControl({
        label: 'Filter comments',
        focusKey: 'comments-filter',
        value: query.filter,
        options: FILTER_OPTIONS,
        onChange: (filter) => onQueryChange({ filter, limit: COMMENTS_PAGE_SIZE }),
      }),
      selectControl({
        label: 'Sort comments',
        focusKey: 'comments-sort',
        value: query.sort,
        options: SORT_OPTIONS,
        onChange: (sort) => onQueryChange({ sort, limit: COMMENTS_PAGE_SIZE }),
      }),
      h('button', { type: 'button', class: 'button', onClick: onExport }, 'Export comments CSV'),
    ),
    h('p', { class: 'muted', role: 'status' }, `Showing ${formatCount(visible.length)} of ${formatCount(matching.length)} matching comments`),
    visible.length > 0
      ? h('ul', { class: 'comment-list card' }, visible.map((comment) => commentRow(comment, { post: postsById.get(comment.postId), showPost: true })))
      : emptyState({ title: 'No matching comments', body: 'Try a different search or filter.' }),
    matching.length > visible.length
      ? h(
        'button',
        {
          type: 'button',
          class: 'button',
          dataset: { focusKey: 'comments-more' },
          onClick: () => onQueryChange({ limit: query.limit + COMMENTS_PAGE_SIZE }),
        },
        `Show ${formatCount(Math.min(COMMENTS_PAGE_SIZE, matching.length - visible.length))} more`,
      )
      : null,
  ];
}

function filterComments(comments, postsById, query) {
  const keep = FILTERS[query.filter] ?? FILTERS[CommentFilter.ALL];
  const needle = query.search.trim().toLowerCase();

  return comments.filter((comment) => {
    if (!keep(comment)) {
      return false;
    }

    if (!needle) {
      return true;
    }

    const haystack = [comment.text, comment.author.name, postsById.get(comment.postId)?.text ?? ''].join(' ').toLowerCase();

    return haystack.includes(needle);
  });
}

function displayEmoji(symbol) {
  return symbol.codePointAt(0) < FIRST_SUPPLEMENTARY_CODE_POINT ? `${symbol}${EMOJI_PRESENTATION}` : symbol;
}
