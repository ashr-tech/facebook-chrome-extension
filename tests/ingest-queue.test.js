import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { IngestQueue } from '../src/content/ingest-queue.js';

describe('IngestQueue', () => {
  it('holds responses while paused and reports when everything has been processed', async () => {
    const processed = [];
    const queue = new IngestQueue((text) => processed.push(text));

    queue.pause();
    queue.push('first');
    queue.push('second');

    await new Promise((resolve) => setTimeout(resolve, 5));

    assert.deepEqual(processed, []);

    const idle = queue.whenIdle();
    queue.resume();
    await idle;

    assert.deepEqual(processed, ['first', 'second']);
    await queue.whenIdle();
  });

  it('keeps going after a response fails to parse', async () => {
    const processed = [];
    const originalWarn = console.warn;
    console.warn = () => {};

    const queue = new IngestQueue((text) => {
      if (text === 'bad') {
        throw new Error('bad input');
      }

      processed.push(text);
    });

    queue.push('bad');
    queue.push('good');
    await queue.whenIdle();
    console.warn = originalWarn;

    assert.deepEqual(processed, ['good']);
  });
});
