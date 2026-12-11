import { h } from '../utils/dom.js';
import { attachIndexNavigation } from './keyboard-navigation.js';
import { anchorOf, tooltip } from './tooltip.js';

const LEVEL_COUNT = 5;
const HOUR_MARKERS = Object.freeze(['00', '06', '12', '18']);

export function heatmap({ cells, maxValue, valueOf, rowLabel, describe, ariaLabel }) {
  const columns = cells[0]?.length ?? 0;
  const cellElements = [];

  const activate = (index) => {
    const row = Math.floor(index / columns);
    const column = index % columns;

    cellElements.forEach((element, elementIndex) => element.classList.toggle('is-active', elementIndex === index));
    tooltip.show(anchorOf(cellElements[index]), describe(row, column, cells[row][column]));
  };

  const deactivate = () => {
    cellElements.forEach((element) => element.classList.remove('is-active'));
    tooltip.hide();
  };

  const grid = h('div', { class: 'heatmap', role: 'img', 'aria-label': ariaLabel, tabindex: 0 });

  cells.forEach((row, rowIndex) => {
    grid.append(h('span', { class: 'heat-row-label' }, rowLabel(rowIndex)));

    row.forEach((cell) => {
      const index = cellElements.length;
      const element = h('span', { class: 'heat-cell', dataset: { level: String(levelOf(valueOf(cell), maxValue)) } });

      element.addEventListener('pointerenter', () => activate(index));
      element.addEventListener('pointerleave', deactivate);

      cellElements.push(element);
      grid.append(element);
    });
  });

  grid.append(h('span', { 'aria-hidden': 'true' }), ...HOUR_MARKERS.map((marker) => h('span', { class: 'heat-hour-label' }, marker)));

  attachIndexNavigation(grid, { count: cellElements.length, columns, onActivate: activate, onDeactivate: deactivate });

  return h(
    'div',
    { class: 'heatmap-wrap' },
    grid,
    h(
      'div',
      { class: 'heat-legend', 'aria-hidden': 'true' },
      'Fewer',
      Array.from({ length: LEVEL_COUNT }, (_, level) => h('span', { class: 'heat-cell', dataset: { level: String(level + 1) } })),
      'More',
    ),
  );
}

function levelOf(value, maxValue) {
  if (!(value > 0) || !(maxValue > 0)) {
    return 0;
  }

  return Math.max(1, Math.ceil((value / maxValue) * LEVEL_COUNT));
}
