import { Granularity } from '../../shared/analytics/report-builder.js';
import { barList } from '../charts/bar-list.js';
import { chartCard, responsiveChart } from '../charts/chart-card.js';
import { drawColumnChart } from '../charts/column-chart.js';
import { dataTable } from '../charts/data-table.js';
import { heatmap } from '../charts/heatmap.js';
import {
  formatAverage,
  formatCount,
  formatDate,
  formatDuration,
  formatHour,
  formatHourRange,
  formatPercent,
  formatShortDate,
  pluralize,
  weekdayName,
} from '../utils/format.js';
import { COMMENT_DELAY_LABELS, periodNoun, timelineBucketLabel } from '../utils/labels.js';
import { emptyState, notice, sectionHeading, statGrid, statTile } from './components.js';

const CHART_HEIGHT = 160;
const REACTION_TIMES_NOTE = 'Facebook doesn’t share when people react, so comment times show when the audience is active.';

const NO_COMMENTS_NOTE = `No comments loaded yet. Facebook sends a few comments with each post, and opening a post’s comments loads more. ${REACTION_TIMES_NOTE}`;

export function activityView({ report }) {
  if (report.postCount === 0) {
    return [emptyState({ title: 'No activity yet', body: 'Load some posts to see when this page or group is active.' })];
  }

  return [
    sectionHeading('When posts go out'),
    statGrid(
      peakTile({
        slot: report.busiestHour,
        label: 'Busiest posting hour',
        value: (slot) => formatHourRange(slot.index),
        note: (slot) => withTies(pluralize(slot.posts, 'post'), slot.ties, 'hour'),
        missing: 'Needs 2 or more posts in the same hour',
      }),
      peakTile({
        slot: report.busiestWeekday,
        label: 'Busiest posting day',
        value: (slot) => weekdayName(slot.index, 'long'),
        note: (slot) => withTies(pluralize(slot.posts, 'post'), slot.ties, 'day'),
        missing: 'Needs 2 or more posts on the same weekday',
      }),
      peakTile({
        slot: report.bestHour,
        label: 'Best hour for engagement',
        value: (slot) => formatHourRange(slot.index),
        note: engagementNote,
        missing: 'Needs 2 or more posts in at least two hours',
      }),
      peakTile({
        slot: report.bestWeekday,
        label: 'Best day for engagement',
        value: (slot) => weekdayName(slot.index, 'long'),
        note: engagementNote,
        missing: 'Needs 2 or more posts on at least two days',
      }),
    ),
    postsTimelineCard(report),
    postingTimesCard(report),
    hourlyEngagementCard(report),
    sectionHeading('When people comment'),
    audienceActivity(report.commentActivity),
  ];
}

function peakTile({ slot, label, value, note, missing }) {
  return statTile({ value: slot ? value(slot) : '–', label, note: slot ? note(slot) : missing });
}

function engagementNote(slot) {
  return `${formatAverage(slot.averageEngagement)} avg. engagement • ${pluralize(slot.measured, 'post')}`;
}

function withTies(text, ties, noun) {
  return ties > 0 ? `${text} • tied with ${pluralize(ties, `other ${noun}`)}` : text;
}

function audienceActivity(activity) {
  if (activity.total === 0) {
    return notice(NO_COMMENTS_NOTE);
  }

  return [
    statGrid(
      peakTile({
        slot: activity.peakHour,
        label: 'Busiest comment hour',
        value: (slot) => formatHourRange(slot.index),
        note: (slot) => withTies(`${pluralize(slot.count, 'comment')} of ${formatCount(activity.total)}`, slot.ties, 'hour'),
        missing: 'Needs 2 or more comments in the same hour',
      }),
      peakTile({
        slot: activity.peakWeekday,
        label: 'Busiest comment day',
        value: (slot) => weekdayName(slot.index, 'long'),
        note: (slot) => withTies(`${pluralize(slot.count, 'comment')} of ${formatCount(activity.total)}`, slot.ties, 'day'),
        missing: 'Needs 2 or more comments on the same weekday',
      }),
      statTile({
        value: activity.medianDelay != null ? formatDuration(activity.medianDelay) : '–',
        label: 'Typical wait for a comment',
        note: 'Median time from post to comment',
      }),
    ),
    commentTimesCard(activity),
    commentsByHourCard(activity),
    activity.delays.total > 0 ? commentDelayCard(activity.delays) : null,
    notice(`Based on ${pluralize(activity.total, 'loaded comment')} from ${pluralize(activity.people, 'person', 'people')}. ${REACTION_TIMES_NOTE} Open more posts’ comments for a fuller picture.`),
  ];
}

function postsTimelineCard(report) {
  const { granularity, buckets } = report.timeline;
  const period = periodNoun(granularity);

  return chartCard({
    id: 'posts-timeline',
    title: `Posts per ${period}`,
    subtitle: 'How often new posts were published',
    renderChart: () => responsiveChart(CHART_HEIGHT, (width) => drawColumnChart(width, {
      height: CHART_HEIGHT,
      integer: true,
      ariaLabel: `Posts per ${period}`,
      points: buckets.map((bucket) => ({
        value: bucket.posts,
        axisLabel: formatShortDate(bucket.start),
        tooltip: {
          value: pluralize(bucket.posts, 'post'),
          label: timelineBucketLabel(bucket, granularity),
          details: [`${formatCount(bucket.engagement)} engagement`],
        },
      })),
    })),
    renderTable: () => dataTable({
      caption: `Posts per ${period}`,
      columns: [{ label: granularity === Granularity.WEEK ? 'Week of' : 'Day' }, { label: 'Posts', numeric: true }],
      rows: buckets.map((bucket) => [formatDate(bucket.start), formatCount(bucket.posts)]),
    }),
  });
}

function postingTimesCard(report) {
  const { cells, maxPosts } = report.heatmap;

  return chartCard({
    id: 'posting-times',
    title: 'Posting times',
    subtitle: 'Posts by weekday and hour, in your time zone',
    renderChart: () => heatmap({
      cells,
      maxValue: maxPosts,
      valueOf: (cell) => cell.posts,
      rowLabel: (weekday) => weekdayName(weekday),
      ariaLabel: 'Posts by weekday and hour',
      describe: (weekday, hour, cell) => ({
        value: pluralize(cell.posts, 'post'),
        label: `${weekdayName(weekday, 'long')} • ${formatHourRange(hour)}`,
        details: cell.posts > 0 ? [`${formatAverage(cell.engagement / cell.posts)} avg. engagement`] : [],
      }),
    }),
    renderTable: () => dataTable({
      caption: 'Posts by weekday and hour',
      columns: [{ label: 'Day' }, { label: 'Hour' }, { label: 'Posts', numeric: true }, { label: 'Avg. engagement', numeric: true }],
      rows: activeCells(cells, (cell) => cell.posts).map(({ weekday, hour, cell }) => [
        weekdayName(weekday, 'long'),
        formatHourRange(hour),
        formatCount(cell.posts),
        formatAverage(cell.engagement / cell.posts),
      ]),
    }),
  });
}

function hourlyEngagementCard(report) {
  return chartCard({
    id: 'hourly-engagement',
    title: 'Average engagement by hour',
    subtitle: 'Which publishing hours earn the most response',
    renderChart: () => responsiveChart(CHART_HEIGHT, (width) => drawColumnChart(width, {
      height: CHART_HEIGHT,
      ariaLabel: 'Average engagement by publishing hour',
      points: report.hourly.map((slot) => ({
        value: slot.averageEngagement,
        axisLabel: formatHour(slot.index),
        tooltip: {
          value: formatAverage(slot.averageEngagement),
          label: formatHourRange(slot.index),
          details: [pluralize(slot.posts, 'post')],
        },
      })),
    })),
    renderTable: () => dataTable({
      caption: 'Average engagement by hour',
      columns: [{ label: 'Hour' }, { label: 'Posts', numeric: true }, { label: 'Avg. engagement', numeric: true }],
      rows: report.hourly.map((slot) => [formatHourRange(slot.index), formatCount(slot.posts), formatAverage(slot.averageEngagement)]),
    }),
  });
}

function commentTimesCard(activity) {
  const { cells, maxComments } = activity.heatmap;

  return chartCard({
    id: 'comment-times',
    title: 'Comment times',
    subtitle: 'Loaded comments by weekday and hour, in your time zone',
    renderChart: () => heatmap({
      cells,
      maxValue: maxComments,
      valueOf: (cell) => cell.comments,
      rowLabel: (weekday) => weekdayName(weekday),
      ariaLabel: 'Comments by weekday and hour',
      describe: (weekday, hour, cell) => ({
        value: pluralize(cell.comments, 'comment'),
        label: `${weekdayName(weekday, 'long')} • ${formatHourRange(hour)}`,
        details: [],
      }),
    }),
    renderTable: () => dataTable({
      caption: 'Comments by weekday and hour',
      columns: [{ label: 'Day' }, { label: 'Hour' }, { label: 'Comments', numeric: true }],
      rows: activeCells(cells, (cell) => cell.comments).map(({ weekday, hour, cell }) => [
        weekdayName(weekday, 'long'),
        formatHourRange(hour),
        formatCount(cell.comments),
      ]),
    }),
  });
}

function commentsByHourCard(activity) {
  return chartCard({
    id: 'comments-by-hour',
    title: 'Comments by hour',
    subtitle: 'What time of day people comment',
    renderChart: () => responsiveChart(CHART_HEIGHT, (width) => drawColumnChart(width, {
      height: CHART_HEIGHT,
      integer: true,
      ariaLabel: 'Comments by hour of day',
      points: activity.hourly.map((slot) => ({
        value: slot.count,
        axisLabel: formatHour(slot.index),
        tooltip: {
          value: pluralize(slot.count, 'comment'),
          label: formatHourRange(slot.index),
          details: [`${formatPercent((slot.count / activity.total) * 100)} of loaded comments`],
        },
      })),
    })),
    renderTable: () => dataTable({
      caption: 'Comments by hour of day',
      columns: [{ label: 'Hour' }, { label: 'Comments', numeric: true }, { label: 'Share', numeric: true }],
      rows: activity.hourly.map((slot) => [
        formatHourRange(slot.index),
        formatCount(slot.count),
        formatPercent((slot.count / activity.total) * 100),
      ]),
    }),
  });
}

function commentDelayCard(delays) {
  const share = (bucket) => formatPercent((bucket.count / delays.total) * 100);

  return chartCard({
    id: 'comment-delay',
    title: 'How soon people comment',
    subtitle: 'Time between a post going up and each loaded comment',
    renderChart: () => barList({
      ariaLabel: 'Comments by time after posting',
      items: delays.buckets.map((bucket) => ({
        label: COMMENT_DELAY_LABELS[bucket.key],
        value: bucket.count,
        valueText: formatCount(bucket.count),
        tooltip: {
          value: pluralize(bucket.count, 'comment'),
          label: COMMENT_DELAY_LABELS[bucket.key],
          details: [`${share(bucket)} of timed comments`],
        },
      })),
    }),
    renderTable: () => dataTable({
      caption: 'Comments by time after posting',
      columns: [{ label: 'After posting' }, { label: 'Comments', numeric: true }, { label: 'Share', numeric: true }],
      rows: delays.buckets.map((bucket) => [COMMENT_DELAY_LABELS[bucket.key], formatCount(bucket.count), share(bucket)]),
    }),
  });
}

function activeCells(cells, valueOf) {
  return cells.flatMap((row, weekday) => row
    .map((cell, hour) => ({ weekday, hour, cell }))
    .filter(({ cell }) => valueOf(cell) > 0));
}
