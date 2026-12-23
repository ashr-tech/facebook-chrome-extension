const COMMENT_SELECTOR = '[role="article"][aria-label]';
const UNLABELLED_BUTTON_SELECTOR = '[role="button"]:not([aria-label])';
const STEP_INTERVAL_MS = 1500;
const MAX_WAIT_STEPS = 10;
const MAX_IDLE_STEPS = 6;
const NUDGE_EVERY_IDLE_STEPS = 2;
const THREAD_SHARE = 0.8;
const MAX_EXPANDERS_PER_STEP = 3;
const MAX_DURATION_MS = 3 * 60 * 1000;
const MAX_EXPANDER_TEXT_LENGTH = 60;
const DIGIT = /\d/;
const SCROLLABLE_OVERFLOW = /(auto|scroll)/;

export const CommentLoadOutcome = Object.freeze({
  TARGET_REACHED: 'target-reached',
  END_OF_COMMENTS: 'end-of-comments',
  NO_COMMENTS: 'no-comments',
  TIMEOUT: 'timeout',
  STOPPED: 'stopped',
  NAVIGATED: 'navigated',
});

export class CommentLoader {
  #countComments;
  #onProgress;
  #task = null;
  #resolve = null;
  #timer = null;
  #clicked = new WeakSet();
  #startCount = 0;
  #lastCount = 0;
  #idleSteps = 0;
  #waitSteps = 0;
  #startedAt = 0;

  constructor({ countComments, onProgress }) {
    this.#countComments = countComments;
    this.#onProgress = onProgress;
  }

  get task() {
    return this.#task;
  }

  run(task) {
    this.stop(CommentLoadOutcome.STOPPED);

    this.#task = task;
    this.#startCount = this.#countComments(task.target.postId);
    this.#lastCount = this.#startCount;
    this.#idleSteps = 0;
    this.#waitSteps = 0;
    this.#startedAt = Date.now();
    this.#clicked = new WeakSet();

    return new Promise((resolve) => {
      this.#resolve = resolve;
      this.#timer = setInterval(() => this.#step(), STEP_INTERVAL_MS);
    });
  }

  stop(outcome = CommentLoadOutcome.STOPPED) {
    if (!this.#task) {
      return false;
    }

    this.#finish(outcome);

    return true;
  }

  #step() {
    const { target, limit } = this.#task;
    const count = this.#countComments(target.postId);

    if (count >= Math.min(target.comments, limit)) {
      this.#finish(CommentLoadOutcome.TARGET_REACHED);

      return;
    }

    if (Date.now() - this.#startedAt > MAX_DURATION_MS) {
      this.#finish(CommentLoadOutcome.TIMEOUT);

      return;
    }

    const thread = findCommentThread();

    if (!thread) {
      this.#waitSteps += 1;

      if (this.#waitSteps >= MAX_WAIT_STEPS) {
        this.#finish(count > this.#startCount ? CommentLoadOutcome.END_OF_COMMENTS : CommentLoadOutcome.NO_COMMENTS);
      }

      return;
    }

    const expanded = this.#expandReplies(thread);

    this.#idleSteps = count > this.#lastCount || expanded > 0 ? 0 : this.#idleSteps + 1;
    this.#lastCount = count;
    this.#onProgress();

    if (this.#idleSteps >= MAX_IDLE_STEPS) {
      this.#finish(CommentLoadOutcome.END_OF_COMMENTS);

      return;
    }

    if (this.#idleSteps > 0 && this.#idleSteps % NUDGE_EVERY_IDLE_STEPS === 0) {
      scrollBack(thread.scroller);
    } else {
      scrollToEnd(thread.scroller);
    }
  }

  #expandReplies(thread) {
    const expanders = findReplyExpanders(thread)
      .filter((button) => !this.#clicked.has(button))
      .slice(0, MAX_EXPANDERS_PER_STEP);

    for (const button of expanders) {
      this.#clicked.add(button);
      button.click();
    }

    return expanders.length;
  }

  #finish(outcome) {
    clearInterval(this.#timer);

    const loaded = Math.max(0, this.#countComments(this.#task.target.postId) - this.#startCount);
    const resolve = this.#resolve;

    this.#timer = null;
    this.#task = null;
    this.#resolve = null;

    resolve({ outcome, loaded });
  }
}

function findCommentThread() {
  const dialog = [...document.querySelectorAll('[role="dialog"]')].reverse().find((candidate) => candidate.querySelector(COMMENT_SELECTOR));
  const visible = [...(dialog ?? document).querySelectorAll(COMMENT_SELECTOR)].filter((element) => element.checkVisibility());

  if (visible.length === 0) {
    return null;
  }

  const last = visible.at(-1);
  const scope = dialog ?? threadScope(last, visible);

  return {
    scope,
    comments: visible.filter((comment) => scope.contains(comment)),
    scroller: scrollableAncestor(last),
  };
}

function threadScope(anchor, comments) {
  const needed = Math.ceil(comments.length * THREAD_SHARE);

  for (let node = anchor.parentElement; node && node !== document.body; node = node.parentElement) {
    if (comments.filter((comment) => node.contains(comment)).length >= needed) {
      return node.parentElement ?? node;
    }
  }

  return document.body;
}

function findReplyExpanders({ scope, comments }) {
  return [...scope.querySelectorAll(UNLABELLED_BUTTON_SELECTOR)].filter((button) => isReplyExpander(button, comments[0]));
}

function isReplyExpander(button, firstComment) {
  const text = button.textContent.trim();

  return text.length > 0
    && text.length <= MAX_EXPANDER_TEXT_LENGTH
    && DIGIT.test(text)
    && !button.closest(COMMENT_SELECTOR)
    && button.checkVisibility()
    && Boolean(firstComment.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING);
}

function scrollableAncestor(element) {
  for (let node = element.parentElement; node && node !== document.body; node = node.parentElement) {
    if (node.scrollHeight > node.clientHeight + 1 && SCROLLABLE_OVERFLOW.test(getComputedStyle(node).overflowY)) {
      return node;
    }
  }

  return null;
}

function scrollToEnd(scroller) {
  if (scroller) {
    scroller.scrollTop = scroller.scrollHeight;

    return;
  }

  const page = document.scrollingElement ?? document.documentElement;

  window.scrollTo({ top: page.scrollHeight, behavior: 'auto' });
}

function scrollBack(scroller) {
  if (scroller) {
    scroller.scrollTop -= scroller.clientHeight;

    return;
  }

  window.scrollBy({ top: -window.innerHeight, behavior: 'auto' });
}
