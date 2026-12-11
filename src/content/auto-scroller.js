import { AutoScrollStopReason } from '../shared/constants.js';

const STEP_INTERVAL_MS = 1500;
const MAX_IDLE_STEPS = 12;
const NUDGE_EVERY_IDLE_STEPS = 3;
const MAX_DURATION_MS = 10 * 60 * 1000;

const IDLE_STATUS = Object.freeze({
  running: false,
  startCount: 0,
  target: 0,
  collected: 0,
  stopReason: null,
});

export class AutoScroller {
  #countPosts;
  #onChange;
  #timer = null;
  #status = IDLE_STATUS;
  #idleSteps = 0;
  #startedAt = 0;

  constructor({ countPosts, onChange }) {
    this.#countPosts = countPosts;
    this.#onChange = onChange;
  }

  status() {
    return { ...this.#status };
  }

  start(batchSize) {
    const startCount = this.#countPosts();

    clearInterval(this.#timer);

    this.#status = { running: true, startCount, target: startCount + batchSize, collected: startCount, stopReason: null };
    this.#idleSteps = 0;
    this.#startedAt = Date.now();
    this.#timer = setInterval(() => this.#step(), STEP_INTERVAL_MS);

    scrollToFeedEnd();
    this.#onChange();
  }

  stop(reason = AutoScrollStopReason.STOPPED) {
    if (!this.#status.running) {
      return;
    }

    clearInterval(this.#timer);
    this.#timer = null;
    this.#status = { ...this.#status, running: false, stopReason: reason };
    this.#onChange();
  }

  #step() {
    const collected = this.#countPosts();

    this.#idleSteps = collected > this.#status.collected ? 0 : this.#idleSteps + 1;
    this.#status = { ...this.#status, collected };

    if (collected >= this.#status.target) {
      this.stop(AutoScrollStopReason.TARGET_REACHED);

      return;
    }

    if (this.#idleSteps >= MAX_IDLE_STEPS) {
      this.stop(AutoScrollStopReason.END_OF_FEED);

      return;
    }

    if (Date.now() - this.#startedAt > MAX_DURATION_MS) {
      this.stop(AutoScrollStopReason.TIMEOUT);

      return;
    }

    if (this.#idleSteps > 0 && this.#idleSteps % NUDGE_EVERY_IDLE_STEPS === 0) {
      window.scrollBy({ top: -window.innerHeight, behavior: 'auto' });
    } else {
      scrollToFeedEnd();
    }

    this.#onChange();
  }
}

function scrollToFeedEnd() {
  const scroller = document.scrollingElement ?? document.documentElement;

  window.scrollTo({ top: scroller.scrollHeight, behavior: 'auto' });
}
