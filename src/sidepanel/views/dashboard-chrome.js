import { AUTO_SCROLL_BATCH_SIZES, COMMENT_RUN_POST_COUNTS, CommentRunStatus } from '../../shared/constants.js';
import { isCommentRunActive } from '../../shared/storage/comment-run-store.js';
import { h } from '../utils/dom.js';
import { formatCount, formatDate, initials, pluralize } from '../utils/format.js';
import { ENTITY_KIND_LABELS, RANGE_OPTIONS, STOP_REASON_MESSAGES, commentRunMessage, formatAudience } from '../utils/labels.js';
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

export function collectionPanel({
  postCount,
  commentCount,
  commentTargetCount,
  autoScroll,
  commentRun,
  commentTask,
  batchSize,
  commentPostCount,
  actions,
}) {
  const isLoadingComments = isCommentRunActive(commentRun);
  const isBusy = autoScroll.running || isLoadingComments;

  return h(
    'section',
    { class: 'card', 'aria-label': 'Collection' },
    h(
      'div',
      { class: 'collect-summary' },
      h(
        'p',
        { class: 'collect-count' },
        h('strong', null, formatCount(postCount)),
        ` ${postCount === 1 ? 'post' : 'posts'} • `,
        h('strong', null, formatCount(commentCount)),
        ` ${commentCount === 1 ? 'comment' : 'comments'} collected`,
      ),
      collectionStatus({ autoScroll, commentRun, commentTask }),
    ),
    h(
      'div',
      { class: 'toolbar' },
      autoScroll.running
        ? h('button', { type: 'button', class: 'button button-primary', onClick: actions.stopAutoScroll }, 'Stop loading')
        : [
          countSelect({
            label: 'Number of posts to load',
            focusKey: 'batch-size',
            options: AUTO_SCROLL_BATCH_SIZES,
            value: batchSize,
            format: (size) => `+${size} posts`,
            disabled: isBusy,
            onChange: actions.setBatchSize,
          }),
          h('button', { type: 'button', class: 'button button-primary', disabled: isBusy, onClick: actions.startAutoScroll }, 'Load more posts'),
        ],
    ),
    h(
      'div',
      { class: 'toolbar' },
      isLoadingComments
        ? h('button', { type: 'button', class: 'button button-primary', disabled: commentRun.status === CommentRunStatus.RETURNING, onClick: actions.stopCommentRun }, 'Stop loading comments')
        : [
          countSelect({
            label: 'Number of posts to load comments from',
            focusKey: 'comment-post-count',
            options: COMMENT_RUN_POST_COUNTS,
            value: commentPostCount,
            format: (count) => `Top ${count} posts`,
            disabled: isBusy,
            onChange: actions.setCommentPostCount,
          }),
          h(
            'button',
            {
              type: 'button',
              class: 'button button-primary',
              disabled: isBusy || commentTargetCount === 0,
              title: commentTargetCount === 0 ? 'Every loaded post with comments has had its comments collected' : null,
              onClick: actions.startCommentRun,
            },
            'Load comments',
          ),
        ],
    ),
    h(
      'div',
      { class: 'toolbar' },
      h('button', { type: 'button', class: 'button', disabled: postCount === 0, onClick: actions.exportCsv }, 'Export posts CSV'),
      h('button', { type: 'button', class: 'button', disabled: commentCount === 0, onClick: actions.exportCommentsCsv }, 'Export comments CSV'),
      h('button', { type: 'button', class: 'button', disabled: postCount === 0, onClick: actions.exportJson }, 'Export JSON'),
      h('button', { type: 'button', class: 'button', disabled: postCount === 0 || isBusy, title: 'Clear collected posts and comments', onClick: actions.resetCollection }, 'Clear'),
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

function countSelect({ label, focusKey, options, value, format, disabled, onChange }) {
  return h(
    'select',
    {
      class: 'select',
      'aria-label': label,
      disabled,
      dataset: { focusKey },
      onChange: (event) => onChange(Number(event.target.value)),
    },
    options.map((option) => h('option', { value: option, selected: option === value }, format(option))),
  );
}

function collectionStatus({ autoScroll, commentRun, commentTask }) {
  if (isCommentRunActive(commentRun)) {
    return commentProgress(commentRun, commentTask);
  }

  if (autoScroll.running) {
    return loadingProgress(autoScroll);
  }

  return h('p', { class: 'muted' }, idleMessage(autoScroll, commentRun));
}

function commentProgress(run, task) {
  const postCount = run.queue.length;
  const currentShare = task ? Math.min(1, task.loaded / Math.max(1, Math.min(task.total, run.perPostLimit))) : 0;
  const progress = Math.min(1, (run.postsCompleted + currentShare) / postCount);

  const message = run.status === CommentRunStatus.RETURNING
    ? 'Going back to the page'
    : task
      ? `Loading comments • post ${formatCount(task.position)} of ${formatCount(task.count)} • ${formatCount(task.loaded)} of ${formatCount(task.total)} comments`
      : `Opening post ${formatCount(Math.min(run.index + 1, postCount))} of ${formatCount(postCount)}`;

  return [
    h(
      'div',
      {
        class: 'meter',
        role: 'progressbar',
        'aria-label': 'Loading comments',
        'aria-valuemin': 0,
        'aria-valuemax': postCount,
        'aria-valuenow': run.postsCompleted,
      },
      h('div', { class: 'meter-fill', style: { '--ratio': String(progress) } }),
    ),
    h('p', { class: 'muted' }, message),
  ];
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

function idleMessage(autoScroll, commentRun) {
  return STOP_REASON_MESSAGES[autoScroll.stopReason]
    ?? commentRunMessage(commentRun)
    ?? 'Posts are collected as this page loads them. Load comments opens the most-discussed posts and collects their comments.';
}

function coverageText(report) {
  if (!report.coverage) {
    return 'No dated posts in this range yet';
  }

  const pending = report.postCount - report.measuredCount;
  const range = `Posts from ${formatDate(report.coverage.oldest)} to ${formatDate(report.coverage.newest)}`;

  return pending > 0 ? `${range} • ${pluralize(pending, 'post')} still loading counts` : range;
}
