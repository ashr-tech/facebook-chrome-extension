(() => {
  // Runs in the page's MAIN world. Keep EVENT_NAME and MARKERS in sync with src/shared/constants.js.
  const EVENT_NAME = 'fba:graphql-response';
  const INSTALLED_FLAG = Symbol.for('fba.networkHook');
  const GRAPHQL_PATH = /\/api\/graphql\/?(?:\?|$)/;

  const MARKERS = [
    '"post_id"',
    '"profile_header_renderer"',
    '"group_member_profiles"',
    '"comet_ufi_summary_and_actions_renderer"',
    '"__typename":"Comment"',
  ];

  if (window[INSTALLED_FLAG]) {
    return;
  }

  Object.defineProperty(window, INSTALLED_FLAG, { value: true });

  const requestUrls = new WeakMap();

  const isGraphqlUrl = (url) => GRAPHQL_PATH.test(String(url ?? ''));

  const isRelevant = (text) => typeof text === 'string' && MARKERS.some((marker) => text.includes(marker));

  const emit = (text) => {
    if (isRelevant(text)) {
      document.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: text }));
    }
  };

  const nativeOpen = XMLHttpRequest.prototype.open;
  const nativeSend = XMLHttpRequest.prototype.send;

  XMLHttpRequest.prototype.open = function open(method, url, ...rest) {
    requestUrls.set(this, url);

    return nativeOpen.call(this, method, url, ...rest);
  };

  XMLHttpRequest.prototype.send = function send(body) {
    if (isGraphqlUrl(requestUrls.get(this))) {
      this.addEventListener('load', () => {
        if (this.responseType === '' || this.responseType === 'text') {
          emit(this.responseText);
        }
      });
    }

    return nativeSend.call(this, body);
  };

  const nativeFetch = window.fetch;

  window.fetch = function fetch(input, init) {
    const response = nativeFetch.call(this, input, init);
    const url = typeof input === 'string' || input instanceof URL ? input : input?.url;

    if (isGraphqlUrl(url)) {
      response
        .then((result) => result.clone().text())
        .then(emit)
        .catch(() => {});
    }

    return response;
  };
})();
