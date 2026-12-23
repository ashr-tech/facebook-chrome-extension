import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { analyzeComments, isQuestion } from '../src/shared/analytics/comment-insights.js';

function comment(id, text, { reactions = 0, replies = 0, depth = 0, mentions = [], createdAt = Number(id) } = {}) {
  return { id, postId: 'p1', depth, createdAt, author: { id: `a${id}`, name: `Person ${id}`, url: null }, text, mentions, reactions, replies };
}

describe('analyzeComments', () => {
  const comments = [
    comment('1', 'Flutter is great, I love Flutter 😍😍', { reactions: 9 }),
    comment('2', 'Apakah flutter bisa untuk desktop?', { reactions: 2, replies: 3 }),
    comment('3', 'Rina Saputra cek flutter ini 😍', { mentions: ['Rina Saputra'], depth: 1 }),
    comment('4', ''),
    comment('5', 'How do I start with Dart and Flutter', { reactions: 2, replies: 5 }),
    comment('6', 'Rina setuju, dart mantap 👍'),
  ];

  const insights = analyzeComments(comments);

  it('counts replies, questions, tags and comments without text', () => {
    assert.equal(insights.total, 6);
    assert.equal(insights.replies, 1);
    assert.equal(insights.questions, 2);
    assert.equal(insights.tagging, 1);
    assert.equal(insights.textless, 1);
    assert.equal(insights.averageWords, (6 + 5 + 5 + 8 + 4) / 5);
  });

  it('finds common words, leaving out filler words and tagged names', () => {
    assert.deepEqual(insights.words.map((entry) => [entry.term, entry.comments, entry.count]), [
      ['flutter', 4, 5],
      ['dart', 2, 2],
    ]);
  });

  it('ranks emoji by the number of comments that use them', () => {
    assert.deepEqual(insights.emoji.map((entry) => [entry.term, entry.comments, entry.count]), [['😍', 2, 3], ['👍', 1, 1]]);
  });

  it('ranks the comments people responded to most', () => {
    assert.deepEqual(insights.topComments.map((item) => item.id), ['1', '5', '2']);
    assert.deepEqual(insights.topQuestions.map((item) => item.id), ['5', '2']);
  });

  it('recognises questions by a question mark or an opening question word', () => {
    assert.equal(isQuestion(comment('7', 'gimana caranya install')), true);
    assert.equal(isQuestion(comment('8', 'Kapan rilis')), true);
    assert.equal(isQuestion(comment('9', 'Mantap sekali')), false);
  });

  it('returns empty figures when nothing was loaded', () => {
    const empty = analyzeComments([]);

    assert.equal(empty.total, 0);
    assert.equal(empty.averageWords, 0);
    assert.deepEqual(empty.words, []);
  });
});
