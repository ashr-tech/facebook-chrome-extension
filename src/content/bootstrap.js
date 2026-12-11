(() => {
  // Classic content scripts cannot be ES modules, so this loader buffers network events
  // until the module graph is ready. Keep EVENT_NAME in sync with src/shared/constants.js.
  const EVENT_NAME = 'fba:graphql-response';

  if (globalThis.__fbaContentLoaded) {
    return;
  }

  globalThis.__fbaContentLoaded = true;

  const bufferedResponses = [];

  const bufferResponse = (event) => {
    if (typeof event.detail === 'string') {
      bufferedResponses.push(event.detail);
    }
  };

  document.addEventListener(EVENT_NAME, bufferResponse);

  import(chrome.runtime.getURL('src/content/main.js'))
    .then(({ start }) => {
      document.removeEventListener(EVENT_NAME, bufferResponse);
      start({ bufferedResponses: bufferedResponses.splice(0) });
    })
    .catch((error) => {
      document.removeEventListener(EVENT_NAME, bufferResponse);
      console.error('[FB Analytics] Failed to start the content script.', error);
    });
})();
