import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { postsToCsv } from '../src/shared/export/posts-csv.js';

const basePost = {
  id: '1',
  url: 'https://www.facebook.com/posts/1',
  createdAt: Date.UTC(2026, 11, 1, 10, 0),
  authors: [{ id: 'a1', name: 'Jane "JD" Doe', url: null }],
  type: 'photo',
  metrics: { reactions: 4, comments: 2, shares: 1, reactionBreakdown: { like: 3, love: 1 } },
  engagement: 7,
  hashtags: ['#one', '#two'],
  text: 'Line one\nLine two, with comma',
};

describe('postsToCsv', () => {
  it('writes a header and quotes cells that need it', () => {
    const [header, row] = postsToCsv([basePost]).split('\r\n');
    const columns = header.split(',');

    assert.equal(columns[0], 'post_id');
    assert.equal(columns.at(-1), 'text');
    assert.ok(row.startsWith('1,https://www.facebook.com/posts/1,2026-12-01T10:00:00.000Z,"Jane ""JD"" Doe",a1,,photo,4,2,1,7,0,3,1,0,0,0,0,0,0,#one #two,'));
    assert.ok(postsToCsv([basePost]).endsWith('"Line one\nLine two, with comma"'));
  });

  it('neutralizes spreadsheet formulas in text cells', () => {
    const csv = postsToCsv([{ ...basePost, text: '=HYPERLINK("http://evil")' }]);

    assert.ok(csv.endsWith('"\'=HYPERLINK(""http://evil"")"'));
  });

  it('counts the comments loaded for each post', () => {
    const [, row] = postsToCsv([{ ...basePost, loadedComments: [{ id: 'c1' }, { id: 'c2' }] }]).split('\r\n');

    assert.ok(row.includes(',photo,4,2,1,7,2,3,1,'));
  });

  it('leaves metric cells empty when a post has no metrics yet', () => {
    const [, row] = postsToCsv([{ ...basePost, metrics: null, hashtags: [], text: 'x' }]).split('\r\n');

    assert.ok(row.includes('photo,,,,,0,,,,,,,,,,x'));
  });
});
