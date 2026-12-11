import { fromDayKey } from '../../shared/time.js';
import { chartCard, responsiveChart } from '../charts/chart-card.js';
import { dataTable } from '../charts/data-table.js';
import { drawLineChart } from '../charts/line-chart.js';
import { h } from '../utils/dom.js';
import { formatCount, formatDate, formatFullCount, formatPercent, formatShortDate, formatSignedCount } from '../utils/format.js';
import { audienceNoun, audienceTitle } from '../utils/labels.js';
import { emptyState, hero, notice, statGrid, statTile } from './components.js';

const CHART_HEIGHT = 180;
const RECORDING_NOTE = 'A data point is saved once a day when you open this page or group. History stays in this browser.';

export function growthView({ entity, history }) {
  if (history.length === 0) {
    return [
      emptyState({
        title: 'No audience history yet',
        body: entity.audience
          ? 'Today’s count is being saved now. Come back on another day to see the trend.'
          : 'Facebook is not showing a follower or member count for this page yet.',
      }),
      notice(RECORDING_NOTE),
    ];
  }

  const first = history[0];
  const latest = history.at(-1);
  const kind = latest.kind ?? entity.audience?.kind;

  return [
    hero({
      value: latest.exact ? formatFullCount(latest.count) : formatCount(latest.count),
      label: audienceTitle(kind),
      note: `Last saved ${formatDate(latest.recordedAt)}${latest.exact ? '' : ' • Facebook rounds this number'}`,
    }),
    statGrid(
      history.length > 1 ? changeTile(first, latest) : null,
      statTile({ value: formatCount(history.length), label: history.length === 1 ? 'Day recorded' : 'Days recorded', note: `Since ${formatDate(fromDayKey(first.day))}` }),
    ),
    history.length > 1 ? growthCard(history, kind) : notice('Come back on another day to see how this number changes.'),
    notice(RECORDING_NOTE),
  ];
}

function changeTile(first, latest) {
  const change = latest.count - first.count;
  const percent = first.count > 0 ? (change / first.count) * 100 : null;
  const direction = change > 0 ? 'up' : change < 0 ? 'down' : null;

  const value = h(
    'span',
    { class: direction ? `delta delta-${direction}` : 'delta' },
    direction ? h('span', { 'aria-hidden': 'true' }, direction === 'up' ? '▲' : '▼') : null,
    formatSignedCount(change),
    percent !== null ? ` (${formatPercent(Math.abs(percent))})` : null,
  );

  return statTile({
    value,
    label: direction === 'down' ? 'Decrease' : direction === 'up' ? 'Increase' : 'No change',
    note: `Since ${formatDate(fromDayKey(first.day))}${latest.exact && first.exact ? '' : ' • rounded counts'}`,
  });
}

function growthCard(history, kind) {
  const title = `${audienceTitle(kind)} over time`;

  return chartCard({
    id: 'audience-growth',
    title,
    subtitle: `One saved count of ${audienceNoun(kind)} per day`,
    renderChart: () => responsiveChart(CHART_HEIGHT, (width) => drawLineChart(width, {
      height: CHART_HEIGHT,
      ariaLabel: title,
      points: history.map((point, index) => ({
        x: fromDayKey(point.day),
        value: point.count,
        axisLabel: formatShortDate(fromDayKey(point.day)),
        tooltip: {
          value: formatCount(point.count),
          label: formatDate(fromDayKey(point.day)),
          details: index > 0 ? [`${formatSignedCount(point.count - history[index - 1].count)} since previous record`] : [],
        },
      })),
    })),
    renderTable: () => dataTable({
      caption: title,
      columns: [{ label: 'Day' }, { label: audienceTitle(kind), numeric: true }, { label: 'Change', numeric: true }],
      rows: history.map((point, index) => [
        formatDate(fromDayKey(point.day)),
        formatCount(point.count),
        index > 0 ? formatSignedCount(point.count - history[index - 1].count) : '–',
      ]),
    }),
  });
}
