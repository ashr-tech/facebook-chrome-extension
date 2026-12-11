export class IngestQueue {
  #items = [];
  #scheduled = false;
  #process;

  constructor(process) {
    this.#process = process;
  }

  push(text) {
    this.#items.push(text);
    this.#schedule();
  }

  clear() {
    this.#items.length = 0;
  }

  #schedule() {
    if (this.#scheduled) {
      return;
    }

    this.#scheduled = true;
    setTimeout(() => this.#drainOne(), 0);
  }

  #drainOne() {
    this.#scheduled = false;

    const text = this.#items.shift();

    if (text !== undefined) {
      try {
        this.#process(text);
      } catch (error) {
        console.warn('[FB Analytics] Skipped a response that could not be parsed.', error);
      }
    }

    if (this.#items.length > 0) {
      this.#schedule();
    }
  }
}
