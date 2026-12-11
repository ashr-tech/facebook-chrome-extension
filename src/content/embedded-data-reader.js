import { GRAPHQL_MARKERS } from '../shared/constants.js';

const SCRIPT_SELECTOR = 'script[type="application/json"]';
const LATE_SCAN_DELAY_MS = 3000;

export class EmbeddedDataReader {
  #onText;
  #seen = new WeakSet();
  #lateScanTimer = null;

  #scan = () => {
    for (const script of document.querySelectorAll(SCRIPT_SELECTOR)) {
      if (this.#seen.has(script)) {
        continue;
      }

      this.#seen.add(script);

      const text = script.textContent ?? '';

      if (GRAPHQL_MARKERS.some((marker) => text.includes(marker))) {
        this.#onText(text);
      }
    }
  };

  #scanAfterLoad = () => {
    this.#scan();
    this.#lateScanTimer = setTimeout(this.#scan, LATE_SCAN_DELAY_MS);
  };

  constructor(onText) {
    this.#onText = onText;
  }

  start() {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', this.#scan, { once: true });
    } else {
      this.#scan();
    }

    if (document.readyState === 'complete') {
      this.#scanAfterLoad();
    } else {
      window.addEventListener('load', this.#scanAfterLoad, { once: true });
    }
  }

  stop() {
    document.removeEventListener('DOMContentLoaded', this.#scan);
    window.removeEventListener('load', this.#scanAfterLoad);
    clearTimeout(this.#lateScanTimer);
  }
}
