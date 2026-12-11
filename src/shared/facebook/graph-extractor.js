import { isCommentNode, parseComment } from './comment-parser.js';
import { isGroupHeader, isProfileHeaderHolder, parseGroupHeader, parseProfileHeader } from './entity-parser.js';
import { findAll } from './graph-walker.js';
import { isFeedStory, parseStory, readStandaloneFeedback } from './story-parser.js';

export const GraphRecordKind = Object.freeze({
  POST: 'post',
  METRICS: 'metrics',
  COMMENT: 'comment',
  ENTITY: 'entity',
  PAGE_CATEGORY: 'page-category',
});

const MAX_DEPTH = 400;

export function extractGraphRecords(root, { locale, capturedAt }) {
  const records = [];
  const context = { locale, capturedAt };
  const stack = [{ value: root, depth: 0 }];

  while (stack.length > 0) {
    const { value, depth } = stack.pop();

    if (value == null || typeof value !== 'object' || depth > MAX_DEPTH) {
      continue;
    }

    if (Array.isArray(value)) {
      for (let index = value.length - 1; index >= 0; index -= 1) {
        stack.push({ value: value[index], depth: depth + 1 });
      }

      continue;
    }

    if (isFeedStory(value)) {
      records.push({ kind: GraphRecordKind.POST, post: parseStory(value, capturedAt) });

      for (const comment of findAll(value, isCommentNode)) {
        records.push({ kind: GraphRecordKind.COMMENT, comment: parseComment(comment, context) });
      }

      continue;
    }

    if (isCommentNode(value)) {
      records.push({ kind: GraphRecordKind.COMMENT, comment: parseComment(value, context) });
    }

    const standaloneFeedback = readStandaloneFeedback(value);

    if (standaloneFeedback) {
      records.push({ kind: GraphRecordKind.METRICS, ...standaloneFeedback });

      continue;
    }

    if (isProfileHeaderHolder(value)) {
      records.push({ kind: GraphRecordKind.ENTITY, entity: parseProfileHeader(value, context) });
    }

    if (isGroupHeader(value)) {
      records.push({ kind: GraphRecordKind.ENTITY, entity: parseGroupHeader(value, context) });
    }

    if (typeof value.category_name === 'string' && value.id != null) {
      records.push({ kind: GraphRecordKind.PAGE_CATEGORY, pageId: String(value.id), category: value.category_name });
    }

    const keys = Object.keys(value);

    for (let index = keys.length - 1; index >= 0; index -= 1) {
      stack.push({ value: value[keys[index]], depth: depth + 1 });
    }
  }

  return records;
}
