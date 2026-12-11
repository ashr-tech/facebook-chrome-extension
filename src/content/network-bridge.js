import { GRAPHQL_RESPONSE_EVENT } from '../shared/constants.js';

export class NetworkBridge {
  #onResponse;

  #listener = (event) => {
    if (typeof event.detail === 'string') {
      this.#onResponse(event.detail);
    }
  };

  constructor(onResponse) {
    this.#onResponse = onResponse;
  }

  connect() {
    document.addEventListener(GRAPHQL_RESPONSE_EVENT, this.#listener);
  }

  disconnect() {
    document.removeEventListener(GRAPHQL_RESPONSE_EVENT, this.#listener);
  }
}
