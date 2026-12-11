import { EntityKind } from '../../shared/constants.js';
import { isEntityActor } from '../../shared/facebook/entity-matching.js';
import { REACTIONS } from '../../shared/facebook/reactions.js';
import { h, replaceContent } from '../utils/dom.js';
import { formatCount, formatDateTime, formatDuration, formatLongDateTime, formatMultiplier, pluralize } from '../utils/format.js';
import { POST_TYPE_LABELS } from '../utils/labels.js';
import { externalLink } from './components.js';

const COMMENTS_SHOWN = 5;
const UNKNOWN_PERSON = 'Unknown person';

const expandedRows = new Set();

export function postRow(post, { entity, scope, rank = null, averageEngagement = null }) {
  const rowKey = `${scope}-${post.id}`;
  const detailsId = `post-details-${rowKey}`;
  const details = h('div', { class: 'post-details', id: detailsId });

  const toggle = h('button', {
    type: 'button',
    class: 'link-button',
    'aria-controls': detailsId,
    dataset: { focusKey: `post-toggle-${rowKey}` },
  });

  const showDetails = () => {
    const expanded = expandedRows.has(rowKey);

    toggle.setAttribute('aria-expanded', String(expanded));
    toggle.textContent = expanded ? 'Hide details' : 'Details';
    details.hidden = !expanded;
    replaceContent(details, expanded ? postDetails(post, averageEngagement) : null);
  };

  toggle.addEventListener('click', () => {
    if (expandedRows.has(rowKey)) {
      expandedRows.delete(rowKey);
    } else {
      expandedRows.add(rowKey);
    }

    showDetails();
  });

  showDetails();

  const meta = [
    showsAuthors(post, entity) ? personLinks(post.authors) : null,
    formatDateTime(post.createdAt),
    POST_TYPE_LABELS[post.type] ?? POST_TYPE_LABELS.other,
  ];

  return h(
    'li',
    { class: 'post-row' },
    h('p', { class: post.text ? 'post-text' : 'post-text is-empty' }, post.text || 'No text in this post'),
    h('p', { class: 'post-meta' }, rank ? [h('span', { class: 'rank', 'aria-label': `Rank ${rank}` }, rank), ' '] : null, joinWithBullets(meta)),
    h(
      'div',
      { class: 'post-metrics' },
      post.metrics
        ? [
          metric('👍', post.metrics.reactions, 'reactions'),
          metric('💬', post.metrics.comments, 'comments'),
          metric('↗', post.metrics.shares, 'shares'),
          h('span', null, h('strong', null, formatCount(post.engagement)), ' engagement'),
        ]
        : h('span', { class: 'muted' }, 'Counts not loaded yet'),
      h('span', { class: 'post-actions' }, toggle, externalLink(post.url, 'Open post')),
    ),
    details,
  );
}

function showsAuthors(post, entity) {
  if (post.authors.length === 0) {
    return false;
  }

  return entity.kind === EntityKind.GROUP || post.authors.some((author) => !isEntityActor(author, entity));
}

function postDetails(post, averageEngagement) {
  const comparesToAverage = post.metrics && averageEngagement > 0;

  return [
    detailSection('Posted', h('p', null, formatLongDateTime(post.createdAt))),
    post.metrics ? detailSection('Reactions', h('p', null, reactionSummary(post.metrics))) : null,
    comparesToAverage
      ? detailSection('Performance', h('p', null, `${formatMultiplier(post.engagement / averageEngagement)} the average post’s engagement`))
      : null,
    detailSection('Comments', commentSummary(post), commentList(post)),
  ];
}

function detailSection(title, ...content) {
  return h('div', { class: 'detail-section' }, h('h4', { class: 'detail-title' }, title), content);
}

function reactionSummary(metrics) {
  const breakdown = metrics.reactionBreakdown ?? {};

  const parts = REACTIONS
    .filter((reaction) => breakdown[reaction.key] > 0)
    .sort((left, right) => breakdown[right.key] - breakdown[left.key])
    .map((reaction) => `${reaction.emoji} ${formatCount(breakdown[reaction.key])} ${reaction.label}`);

  return parts.length > 0 ? parts.join(' • ') : pluralize(metrics.reactions, 'reaction');
}

function commentSummary(post) {
  const loaded = post.loadedComments;
  const first = loaded[0];

  const parts = [
    post.metrics ? `${pluralize(post.metrics.comments, 'comment')} on Facebook` : null,
    `${formatCount(loaded.length)} loaded here`,
    first && post.createdAt != null ? `First loaded comment ${formatDuration(first.createdAt - post.createdAt)} after posting` : null,
  ];

  return [
    h('p', null, parts.filter(Boolean).join(' • ')),
    loaded.length === 0 ? h('p', { class: 'muted' }, 'Open this post’s comments on Facebook to load them here.') : null,
  ];
}

function commentList(post) {
  const comments = [...post.loadedComments]
    .sort((left, right) => right.reactions - left.reactions || left.createdAt - right.createdAt)
    .slice(0, COMMENTS_SHOWN);

  if (comments.length === 0) {
    return null;
  }

  return [
    post.loadedComments.length > COMMENTS_SHOWN ? h('p', { class: 'muted' }, `The ${COMMENTS_SHOWN} loaded comments with the most reactions`) : null,
    h('ul', { class: 'comment-list' }, comments.map((comment) => commentRow(comment, post))),
  ];
}

function commentRow(comment, post) {
  const delay = post.createdAt != null ? comment.createdAt - post.createdAt : null;

  const meta = [
    personLinks([comment.author]),
    formatDateTime(comment.createdAt),
    delay != null && delay >= 0 ? `${formatDuration(delay)} after posting` : null,
    comment.depth > 0 ? 'Reply' : null,
  ];

  const stats = [
    comment.reactions > 0 ? pluralize(comment.reactions, 'reaction') : null,
    comment.replies > 0 ? pluralize(comment.replies, 'reply', 'replies') : null,
  ].filter(Boolean);

  return h(
    'li',
    { class: 'comment-row' },
    h('p', { class: 'comment-meta' }, joinWithBullets(meta)),
    h('p', { class: comment.text ? 'comment-text' : 'comment-text is-empty' }, comment.text || 'No text, likely a sticker or photo'),
    stats.length > 0 ? h('p', { class: 'comment-stats' }, stats.join(' • ')) : null,
  );
}

function personLinks(people) {
  return people.map((person, index) => [index > 0 ? ', ' : null, externalLink(person.url, person.name || UNKNOWN_PERSON)]);
}

function joinWithBullets(parts) {
  return parts
    .filter((part) => part != null)
    .flatMap((part, index) => (index === 0 ? [part] : [' • ', part]));
}

function metric(icon, value, noun) {
  return h(
    'span',
    { title: noun },
    h('span', { 'aria-hidden': 'true' }, `${icon} `),
    formatCount(value),
    h('span', { class: 'visually-hidden' }, ` ${noun}`),
  );
}
