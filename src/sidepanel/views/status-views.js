import { h } from '../utils/dom.js';
import { emptyState } from './components.js';

export function loadingView() {
  return [h('p', { class: 'muted', role: 'status' }, 'Loading…')];
}

export function notFacebookView() {
  return [
    emptyState({
      title: 'Open a Facebook page or group',
      body: 'Go to a page such as facebook.com/yourpage or a group under facebook.com/groups in this tab. Its analytics appear here.',
    }),
  ];
}

export function noRouteView() {
  return [
    emptyState({
      title: 'Choose a page or group',
      body: 'This tab shows Facebook, but not a specific page or group. Open one to see its engagement, posting activity and top posts.',
    }),
  ];
}

export function detectingView({ onReload }) {
  return [
    emptyState({
      title: 'Reading this page',
      body: 'Waiting for Facebook to load the page details. Scroll a little, or reload the tab if nothing appears.',
      action: reloadButton(onReload),
    }),
  ];
}

export function unreachableView({ onReload }) {
  return [
    emptyState({
      title: 'Reload this tab to start',
      body: 'The extension cannot read this tab yet. This happens when it was installed or updated after the tab opened.',
      action: reloadButton(onReload),
    }),
  ];
}

function reloadButton(onReload) {
  return h('button', { type: 'button', class: 'button button-primary', onClick: onReload }, 'Reload tab');
}
