import { STOPWORDS } from './stopwords.js';

const TOP_COMMENTS_LIMIT = 10;
const TOP_QUESTIONS_LIMIT = 10;
const TOP_WORDS_LIMIT = 15;
const TOP_EMOJI_LIMIT = 10;
const MIN_WORD_LENGTH = 3;
const MIN_COMMENTS_PER_WORD = 2;
const LAST_SYMBOL_CODE_POINT = 0x2122;
const URL_PATTERN = /https?:\/\/\S+|www\.\S+/gi;
const WORD_PATTERN = /\p{L}[\p{L}\p{M}'’]*/gu;
const EMOJI_PATTERN = /\p{Extended_Pictographic}/gu;
const APOSTROPHES = /['’]/g;

const QUESTION_STARTERS = new Set([
  'what', 'how', 'why', 'when', 'where', 'who', 'which', 'whose', 'can', 'could', 'would', 'should', 'is', 'are', 'do',
  'does', 'did', 'will', 'anyone', 'apa', 'apakah', 'bagaimana', 'gimana', 'gmn', 'kenapa', 'knp', 'mengapa', 'kapan',
  'dimana', 'mana', 'siapa', 'berapa', 'brp', 'bisakah', 'bolehkah', 'adakah',
]);

export function analyzeComments(comments) {
  const withText = comments.filter((comment) => comment.text.trim().length > 0);
  const questions = comments.filter(isQuestion);

  return {
    total: comments.length,
    replies: comments.filter((comment) => comment.depth > 0).length,
    textless: comments.length - withText.length,
    tagging: comments.filter((comment) => comment.mentions?.length > 0).length,
    questions: questions.length,
    averageWords: withText.length > 0 ? sum(withText.map((comment) => wordsOf(comment.text).length)) / withText.length : 0,
    topComments: rankByResponse(comments.filter((comment) => comment.reactions > 0 || comment.replies > 0)).slice(0, TOP_COMMENTS_LIMIT),
    topQuestions: rankByResponse(questions).slice(0, TOP_QUESTIONS_LIMIT),
    words: rankTerms(comments.map(keywordsOf)).filter((entry) => entry.comments >= MIN_COMMENTS_PER_WORD).slice(0, TOP_WORDS_LIMIT),
    emoji: rankTerms(comments.map((comment) => emojiOf(comment.text))).slice(0, TOP_EMOJI_LIMIT),
  };
}

export function isQuestion(comment) {
  const text = comment.text.trim();

  if (text.includes('?')) {
    return true;
  }

  const [firstWord] = wordsOf(text);

  return firstWord != null && QUESTION_STARTERS.has(firstWord);
}

function wordsOf(text) {
  const words = text.replace(URL_PATTERN, ' ').toLowerCase().match(WORD_PATTERN) ?? [];

  return words.map((word) => word.replace(APOSTROPHES, ''));
}

function keywordsOf(comment) {
  const mentionWords = new Set((comment.mentions ?? []).flatMap(wordsOf));

  return wordsOf(comment.text).filter((word) => word.length >= MIN_WORD_LENGTH && !STOPWORDS.has(word) && !mentionWords.has(word));
}

function emojiOf(text) {
  return (text.match(EMOJI_PATTERN) ?? []).filter((symbol) => symbol.codePointAt(0) > LAST_SYMBOL_CODE_POINT);
}

function rankTerms(termLists) {
  const terms = new Map();

  for (const list of termLists) {
    for (const term of list) {
      const entry = terms.get(term) ?? { term, count: 0, comments: 0 };
      entry.count += 1;
      terms.set(term, entry);
    }

    for (const term of new Set(list)) {
      terms.get(term).comments += 1;
    }
  }

  return [...terms.values()].sort((left, right) => right.comments - left.comments || right.count - left.count || left.term.localeCompare(right.term));
}

function rankByResponse(comments) {
  return [...comments].sort((left, right) => right.reactions - left.reactions || right.replies - left.replies || left.createdAt - right.createdAt);
}

function sum(values) {
  return values.reduce((total, value) => total + value, 0);
}
