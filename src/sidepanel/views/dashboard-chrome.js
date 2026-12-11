import { AUTO_SCROLL_BATCH_SIZES } from '../../shared/constants.js';
import { h } from '../utils/dom.js';
import { formatCount, formatDate, initials, pluralize } from '../utils/format.js';
import { ENTITY_KIND_LABELS, RANGE_OPTIONS, STOP_REASON_MESSAGES, formatAudience } from '../utils/labels.js';
import { segmented } from './components.js';

const RANGE_LABEL = 'Date range';

export function entityHeader(entity) {
  const meta = [
    ENTITY_KIND_LABELS[entity.kind],
    entity.category ?? entity.privacyText,
    formatAudience(entity.audience),
  ].filter(Boolean).join(' • ');

  return h(
    'header',
    { class: 'entity-header' },
    h('div', { class: 'avatar', 'aria-hidden': 'true' }, initials(entity.name)),
    h(
      'div',
      { class: 'entity-heading' },
      h('h1', { class: 'entity-name', title: entity.name }, entity.name),
      h('p', { class: 'entity-meta' }, meta),
    ),
  );
}

export function collectionPanel({ postCount, autoScroll, batchSize, actions }) {
  return h(
    'section',
    { class: 'card', 'aria-label': 'Post collection' },
    h(
      'div',
      { class: 'collect-summary' },
      h('p', { class: 'collect-count' }, h('strong', null, formatCount(postCount)), ` ${postCount === 1 ? 'post' : 'posts'} collected`),
      autoScroll.running ? loadingProgress(autoScroll) : h('p', { class: 'muted' }, idleMessage(autoScroll)),
    ),
    h(
      'div',
      { class: 'toolbar' },
      autoScroll.running
        ? h('button', { type: 'button', class: 'button button-primary', onClick: actions.stopAutoScroll }, 'Stop loading')
        : [
          h(
            'select',
            {
              class: 'select',
              'aria-label': 'Number of posts to load',
              dataset: { focusKey: 'batch-size' },
              onChange: (event) => actions.setBatchSize(Number(event.target.value)),
            },
            AUTO_SCROLL_BATCH_SIZES.map((size) => h('option', { value: size, selected: size === batchSize }, `+${size} posts`)),
          ),
          h('button', { type: 'button', class: 'button button-primary', onClick: actions.startAutoScroll }, 'Load more posts'),
        ],
      h('button', { type: 'button', class: 'button', disabled: postCount === 0, onClick: actions.exportCsv }, 'Export CSV'),
      h('button', { type: 'button', class: 'button', disabled: postCount === 0, onClick: actions.exportJson }, 'Export JSON'),
      h('button', { type: 'button', class: 'button', disabled: postCount === 0 || autoScroll.running, title: 'Clear collected posts', onClick: actions.resetCollection }, 'Clear'),
    ),
  );
}

export function rangeFilter({ range, report, onSelect }) {
  return h(
    'div',
    { class: 'filter-row' },
    segmented({ label: RANGE_LABEL, options: RANGE_OPTIONS, value: range, onSelect }),
    h('p', { class: 'coverage' }, coverageText(report)),
  );
}

export function viewTabs({ views, active, onSelect }) {
  const keys = views.map((view) => view.key);

  const handleKeyDown = (event) => {
    const offset = { ArrowRight: 1, ArrowLeft: -1 }[event.key];

    if (!offset) {
      return;
    }

    event.preventDefault();

    const next = keys[(keys.indexOf(active) + offset + keys.length) % keys.length];
    onSelect(next);
    requestAnimationFrame(() => document.getElementById(`tab-${next}`)?.focus());
  };

  return h(
    'div',
    { class: 'tabs', role: 'tablist', 'aria-label': 'Analytics views', onKeyDown: handleKeyDown },
    views.map((view) => h(
      'button',
      {
        type: 'button',
        role: 'tab',
        class: 'tab',
        id: `tab-${view.key}`,
        'aria-selected': String(view.key === active),
        'aria-controls': 'view-panel',
        tabindex: view.key === active ? 0 : -1,
        onClick: () => onSelect(view.key),
      },
      view.label,
    )),
  );
}

export function footer(collection) {
  return h(
    'p',
    { class: 'footer' },
    `Everything stays in this browser • ${pluralize(collection.responsesParsed, 'Facebook response')} read`,
  );
}

function loadingProgress(autoScroll) {
  const requested = Math.max(1, autoScroll.target - autoScroll.startCount);
  const loaded = Math.max(0, autoScroll.collected - autoScroll.startCount);

  return [
    h(
      'div',
      {
        class: 'meter',
        role: 'progressbar',
        'aria-label': 'Loading posts',
        'aria-valuemin': 0,
        'aria-valuemax': requested,
        'aria-valuenow': Math.min(loaded, requested),
      },
      h('div', { class: 'meter-fill', style: { '--ratio': String(Math.min(1, loaded / requested)) } }),
    ),
    h('p', { class: 'muted' }, `Scrolling the feed • ${formatCount(loaded)} of ${formatCount(requested)} new posts`),
  ];
}

function idleMessage(autoScroll) {
  return STOP_REASON_MESSAGES[autoScroll.stopReason]
    ?? 'Posts are collected as this page loads them. Load more scrolls the feed for you.';
}

function coverageText(report) {
  if (!report.coverage) {
    return 'No dated posts in this range yet';
  }

  const pending = report.postCount - report.measuredCount;
  const range = `Posts from ${formatDate(report.coverage.oldest)} to ${formatDate(report.coverage.newest)}`;

  return pending > 0 ? `${range} • ${pluralize(pending, 'post')} still loading counts` : range;
}
