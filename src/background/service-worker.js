import { FACEBOOK_URL_PATTERNS, MessageType } from '../shared/constants.js';
import { HistoryStore } from '../shared/storage/history-store.js';

const NETWORK_HOOK_FILE = 'src/injected/network-hook.js';
const CONTENT_BOOTSTRAP_FILE = 'src/content/bootstrap.js';

const historyStore = new HistoryStore();

chrome.runtime.onInstalled.addListener(() => {
  enableSidePanelOnActionClick();
  injectIntoOpenFacebookTabs();
});

chrome.runtime.onStartup.addListener(enableSidePanelOnActionClick);

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type !== MessageType.RECORD_ENTITY || !sender.tab) {
    return false;
  }

  historyStore
    .record(message.entity)
    .then(() => sendResponse({ ok: true }))
    .catch((error) => sendResponse({ ok: false, error: String(error) }));

  return true;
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
