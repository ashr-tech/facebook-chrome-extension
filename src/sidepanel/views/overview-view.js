import { DateRange, Granularity } from '../../shared/analytics/report-builder.js';
import { EntityKind } from '../../shared/constants.js';
import { reactionByKey } from '../../shared/facebook/reactions.js';
import { barList } from '../charts/bar-list.js';
import { chartCard, responsiveChart } from '../charts/chart-card.js';
import { drawColumnChart } from '../charts/column-chart.js';
import { dataTable } from '../charts/data-table.js';
import { h } from '../utils/dom.js';
import { formatAverage, formatCount, formatDate, formatPercent, formatShortDate, pluralize } from '../utils/format.js';
import { POST_TYPE_LABELS, formatAudience, periodNoun, timelineBucketLabel } from '../utils/labels.js';
import { emptyState, hero, statGrid, statTile } from './components.js';
import { postRow } from './post-row.js';

const TIMELINE_HEIGHT = 168;
const TOP_POSTS_SHOWN = 5;

const HIGHLIGHTS = Object.freeze([
  { key: 'mostDiscussed', title: 'Most discussed', describe: (post) => pluralize(post.metrics.comments, 'comment') },
  { key: 'mostReacted', title: 'Most reactions', describe: (post) => pluralize(post.metrics.reactions, 'reaction') },
  { key: 'mostShared', title: 'Most shared', describe: (post) => pluralize(post.metrics.shares, 'share') },
]);

export function overviewView({ report, entity, range }) {
  if (report.postCount === 0) {
    return [noPostsState(range)];
  }

  return [
    hero({
      value: formatAverage(report.averages.engagement),
      label: 'Average engagement per post',
      note: `Median ${formatAverage(report.averages.medianEngagement)} • reactions, comments and shares across ${pluralize(report.measuredCount, 'post')}`,
    }),
    statGrid(
      statTile({ value: formatCount(report.postCount), label: 'Posts' }),
      statTile({ value: formatCount(report.totals.reactions), label: 'Reactions' }),
      statTile({ value: formatCount(report.totals.comments), label: 'Comments' }),
      statTile({ value: formatCount(report.totals.shares), label: 'Shares' }),
      statTile({
        value: formatPercent(report.engagementRate),
        label: 'Engagement rate',
        note: entity.audience ? `Per post, of ${formatAudience(entity.audience)}` : 'Audience size not visible',
      }),
      statTile({ value: formatAverage(report.postsPerDay), label: 'Posts per day' }),
      entity.kind === EntityKind.GROUP ? statTile({ value: formatCount(report.uniqueAuthors), label: 'Members posting' }) : null,
    ),
    highlightsCard(report, entity),
    engagementTimelineCard(report),
    contentMixCard(report),
    report.reactionMix.total > 0 ? reactionMixCard(report) : null,
    topPostsCard(report, entity),
    report.hashtags.length > 0 ? hashtagsCard(report) : null,
  ];
}

function noPostsState(range) {
  return emptyState({
    title: 'No posts in this range yet',
    body: range === DateRange.ALL
      ? 'Scroll this page or use Load more posts. The analytics update as posts load.'
      : 'Choose a longer date range, or load more posts to reach further back.',
  });
}

function highlightsCard(report, entity) {
  const groups = new Map();

  for (const highlight of HIGHLIGHTS) {
    const post = report.highlights[highlight.key];

    if (post) {
      const group = groups.get(post.id) ?? { post, highlights: [] };
      group.highlights.push(highlight);
      groups.set(post.id, group);
    }
  }

  if (groups.size === 0) {
    return null;
  }

  return h(
    'section',
    { class: 'card', 'aria-labelledby': 'highlights-title' },
    h(
      'div',
      { class: 'card-heading' },
      h('h3', { class: 'card-title', id: 'highlights-title' }, 'Standout posts'),
      h('p', { class: 'card-subtitle' }, 'The posts people talked about, reacted to and shared most'),
    ),
    [...groups.values()].map(({ post, highlights }) => h(
      'div',
      { class: 'highlight' },
      h('h4', { class: 'highlight-title' }, highlights.map((highlight) => highlight.title).join(' • ')),
      h('p', { class: 'highlight-note' }, highlights.map((highlight) => highlight.describe(post)).join(' • ')),
      h('ul', { class: 'post-list' }, postRow(post, { entity, scope: 'highlight', averageEngagement: report.averages.engagement })),
    )),
  );
}

function engagementTimelineCard(report) {
  const { granularity, buckets } = report.timeline;
  const period = periodNoun(granularity);

  return chartCard({
    id: 'engagement-timeline',
    title: `Engagement per ${period}`,
    subtitle: `Reactions, comments and shares on posts published each ${period}`,
    renderChart: () => responsiveChart(TIMELINE_HEIGHT, (width) => drawColumnChart(width, {
      height: TIMELINE_HEIGHT,
      ariaLabel: `Engagement per ${period}`,
      points: buckets.map((bucket) => ({
        value: bucket.engagement,
        axisLabel: formatShortDate(bucket.start),
        tooltip: {
          value: formatCount(bucket.engagement),
          label: timelineBucketLabel(bucket, granularity),
          details: [pluralize(bucket.posts, 'post')],
        },
      })),
    })),
    renderTable: () => dataTable({
      caption: `Engagement per ${period}`,
      columns: [{ label: granularity === Granularity.WEEK ? 'Week of' : 'Day' }, { label: 'Posts', numeric: true }, { label: 'Engagement', numeric: true }],
      rows: buckets.map((bucket) => [formatDate(bucket.start), formatCount(bucket.posts), formatCount(bucket.engagement)]),
    }),
  });
}

function contentMixCard(report) {
  const typeLabel = (type) => POST_TYPE_LABELS[type] ?? POST_TYPE_LABELS.other;

  return chartCard({
    id: 'content-mix',
    title: 'Content mix',
    subtitle: 'Posts by format',
    renderChart: () => barList({
      ariaLabel: 'Posts by format',
      items: report.contentTypes.map((entry) => ({
        label: typeLabel(entry.type),
        value: entry.posts,
        valueText: formatCount(entry.posts),
        tooltip: {
          value: pluralize(entry.posts, 'post'),
          label: typeLabel(entry.type),
          details: [
            `${formatPercent((entry.posts / report.postCount) * 100)} of posts`,
            `${formatAverage(entry.averageEngagement)} average engagement`,
          ],
        },
      })),
    }),
    renderTable: () => dataTable({
      caption: 'Posts by format',
      columns: [{ label: 'Format' }, { label: 'Posts', numeric: true }, { label: 'Share', numeric: true }, { label: 'Avg. engagement', numeric: true }],
      rows: report.contentTypes.map((entry) => [
        typeLabel(entry.type),
        formatCount(entry.posts),
        formatPercent((entry.posts / report.postCount) * 100),
        formatAverage(entry.averageEngagement),
      ]),
    }),
  });
}

function reactionMixCard(report) {
  const { items, total } = report.reactionMix;

  return chartCard({
    id: 'reaction-mix',
    title: 'Reaction mix',
    subtitle: 'Top reaction types on each post, added together',
    renderChart: () => barList({
      ariaLabel: 'Reactions by type',
      items: items.map((item) => {
        const reaction = reactionByKey(item.key);

        return {
          prefix: reaction.emoji,
          label: reaction.label,
          value: item.count,
          valueText: formatCount(item.count),
          tooltip: {
            value: formatCount(item.count),
            label: reaction.label,
            details: [`${formatPercent(item.share * 100)} of ${formatCount(total)} counted reactions`],
          },
        };
      }),
    }),
    renderTable: () => dataTable({
      caption: 'Reactions by type',
      columns: [{ label: 'Reaction' }, { label: 'Count', numeric: true }, { label: 'Share', numeric: true }],
      rows: items.map((item) => [reactionByKey(item.key).label, formatCount(item.count), formatPercent(item.share * 100)]),
    }),
  });
}

function topPostsCard(report, entity) {
  const posts = report.topPosts.slice(0, TOP_POSTS_SHOWN);

  return h(
    'section',
    { class: 'card', 'aria-labelledby': 'top-posts-title' },
    h(
      'div',
      { class: 'card-heading' },
      h('h3', { class: 'card-title', id: 'top-posts-title' }, 'Top posts'),
      h('p', { class: 'card-subtitle' }, 'Ranked by engagement'),
    ),
    posts.length > 0
      ? h('ol', { class: 'post-list' }, posts.map((post, index) => postRow(post, {
        entity,
        scope: 'top',
        rank: index + 1,
        averageEngagement: report.averages.engagement,
      })))
      : h('p', { class: 'muted' }, 'Engagement counts are still loading.'),
  );
}

function hashtagsCard(report) {
  return chartCard({
    id: 'hashtags',
    title: 'Top hashtags',
    subtitle: 'Hashtags used most often',
    renderChart: () => barList({
      ariaLabel: 'Hashtags by number of posts',
      items: report.hashtags.map((entry) => ({
        label: entry.tag,
        value: entry.posts,
        valueText: formatCount(entry.posts),
        tooltip: {
          value: pluralize(entry.posts, 'post'),
          label: entry.tag,
          details: [`${formatCount(entry.engagement)} total engagement`],
        },
      })),
    }),
    renderTable: () => dataTable({
      caption: 'Hashtags',
      columns: [{ label: 'Hashtag' }, { label: 'Posts', numeric: true }, { label: 'Engagement', numeric: true }],
      rows: report.hashtags.map((entry) => [entry.tag, formatCount(entry.posts), formatCount(entry.engagement)]),
    }),
  });
}
