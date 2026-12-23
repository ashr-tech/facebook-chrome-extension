import { h } from '../utils/dom.js';

const UNKNOWN_PERSON = 'Unknown person';

export function hero({ value, label, note }) {
  return h(
    'section',
    { class: 'card hero' },
    h('p', { class: 'hero-value' }, value),
    h('p', { class: 'hero-label' }, label),
    note ? h('p', { class: 'hero-note' }, note) : null,
  );
}

export function statTile({ value, label, note }) {
  return h(
    'div',
    { class: 'stat' },
    h('span', { class: 'stat-value' }, value),
    h('span', { class: 'stat-label' }, label),
    note ? h('span', { class: 'stat-note' }, note) : null,
  );
}

export function statGrid(...tiles) {
  return h('div', { class: 'stat-grid' }, tiles);
}

export function emptyState({ title, body, action }) {
  return h(
    'section',
    { class: 'empty-state' },
    h('h2', { class: 'empty-state-title' }, title),
    h('p', { class: 'empty-state-body' }, body),
    action ?? null,
  );
}

export function sectionHeading(text) {
  return h('h2', { class: 'section-title' }, text);
}

export function notice(text) {
  return h('p', { class: 'notice' }, text);
}

export function card({ title, subtitle }, ...children) {
  return h(
    'section',
    { class: 'card' },
    h(
      'div',
      { class: 'card-heading' },
      h('h3', { class: 'card-title' }, title),
      subtitle ? h('p', { class: 'card-subtitle' }, subtitle) : null,
    ),
    children,
  );
}

export function segmented({ label, options, value, onSelect }) {
  return h(
    'div',
    { class: 'segmented', role: 'group', 'aria-label': label },
    options.map((option) => h(
      'button',
      {
        type: 'button',
        class: 'segmented-option',
        'aria-pressed': String(option.value === value),
        dataset: { focusKey: `${label}-${option.value}` },
        onClick: () => onSelect(option.value),
      },
      option.label,
    )),
  );
}

export function selectControl({ label, focusKey, value, options, onChange }) {
  return h(
    'select',
    { class: 'select', 'aria-label': label, dataset: { focusKey }, onChange: (event) => onChange(event.target.value) },
    options.map((option) => h('option', { value: option.value, selected: option.value === value }, option.label)),
  );
}

export function externalLink(href, label) {
  return href ? h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, label) : label;
}

export function personLinks(people) {
  return people.map((person, index) => [index > 0 ? ', ' : null, externalLink(person.url, person.name || UNKNOWN_PERSON)]);
}

export function joinWithBullets(parts) {
  return parts
    .filter((part) => part != null)
    .flatMap((part, index) => (index === 0 ? [part] : [' • ', part]));
}
