import { FACEBOOK_URL_PATTERNS, MessageType } from '../shared/constants.js';
import { CommentRunStore } from '../shared/storage/comment-run-store.js';
import { HistoryStore } from '../shared/storage/history-store.js';
import { CommentRunCoordinator } from './comment-run-coordinator.js';

const NETWORK_HOOK_FILE = 'src/injected/network-hook.js';
const CONTENT_BOOTSTRAP_FILE = 'src/content/bootstrap.js';

const historyStore = new HistoryStore();
const commentRuns = new CommentRunCoordinator({ store: new CommentRunStore(), tabs: chrome.tabs });

const TAB_MESSAGE_HANDLERS = Object.freeze({
  [MessageType.RECORD_ENTITY]: async (message) => {
    await historyStore.record(message.entity);

    return { ok: true };
  },
  [MessageType.BEGIN_COMMENT_RUN]: (message, tabId) => commentRuns.begin(tabId, message),
  [MessageType.CLAIM_COMMENT_TASK]: (message, tabId) => commentRuns.claim(tabId, message.url),
  [MessageType.FINISH_COMMENT_TASK]: (message, tabId) => commentRuns.complete(tabId, message),
});

const PANEL_MESSAGE_HANDLERS = Object.freeze({
  [MessageType.STOP_COMMENT_RUN]: (message) => commentRuns.stop(message.tabId),
});

chrome.runtime.onInstalled.addListener(() => {
  enableSidePanelOnActionClick();
  injectIntoOpenFacebookTabs();
});

chrome.runtime.onStartup.addListener(enableSidePanelOnActionClick);

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const tabId = sender.tab?.id;
  const handler = tabId != null ? TAB_MESSAGE_HANDLERS[message?.type] : PANEL_MESSAGE_HANDLERS[message?.type];

  if (!handler) {
    return false;
  }

  handler(message, tabId)
    .then(sendResponse)
    .catch((error) => sendResponse({ ok: false, error: String(error) }));

  return true;
});

chrome.tabs.onRemoved.addListener((tabId) => {
  commentRuns.discard(tabId).catch((error) => console.error('[FB Analytics] Could not clear a comment run.', error));
});

function enableSidePanelOnActionClick() {
  chrome.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: true })
    .catch((error) => console.error('[FB Analytics] Could not configure the side panel.', error));
}

async function injectIntoOpenFacebookTabs() {
  const tabs = await chrome.tabs.query({ url: [...FACEBOOK_URL_PATTERNS] });

  await Promise.allSettled(tabs.map((tab) => injectIntoTab(tab.id)));
}

async function injectIntoTab(tabId) {
  await chrome.scripting.executeScript({
    target: { tabId },
    files: [NETWORK_HOOK_FILE],
    world: 'MAIN',
    injectImmediately: true,
  });

  await chrome.scripting.executeScript({
    target: { tabId },
    files: [CONTENT_BOOTSTRAP_FILE],
    injectImmediately: true,
  });
}
