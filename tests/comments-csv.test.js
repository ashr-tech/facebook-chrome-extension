import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { commentsToCsv } from '../src/shared/export/comments-csv.js';

const post = {
  id: '11',
  url: 'https://www.facebook.com/acme/posts/pfbid0abc',
  text: 'Launch day',
  loadedComments: [
    {
      id: '901',
      postId: '11',
      depth: 1,
      createdAt: Date.UTC(2026, 11, 1, 10, 0),
      author: { id: 'a1', name: 'Rina', url: 'https://www.facebook.com/rina' },
      text: '=SUM(A1) "quoted", ok',
      mentions: ['Budi', 'Sari'],
      reactions: 4,
      replies: 0,
    },
  ],
};

describe('commentsToCsv', () => {
  it('writes one row per loaded comment with a link to the comment', () => {
    const [header, row] = commentsToCsv([post, { id: '12', url: null, text: '', loadedComments: [] }]).split('\r\n');

    assert.equal(header, 'comment_id,post_id,comment_url,created_at,author_name,author_id,author_url,is_reply,reactions,replies,mentions,post_text,text');
    assert.equal(
      row,
      '901,11,https://www.facebook.com/acme/posts/pfbid0abc?comment_id=901,2026-12-01T10:00:00.000Z,Rina,a1,https://www.facebook.com/rina,1,4,0,Budi; Sari,Launch day,"\'=SUM(A1) ""quoted"", ok"',
    );
  });
});
