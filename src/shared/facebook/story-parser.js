import { PostType } from '../constants.js';
import { findFirst, getPath } from './graph-walker.js';
import { reactionKeyForId } from './reactions.js';
import { groupKeyFromUrl } from './route-parser.js';

const MAX_TEXT_LENGTH = 2000;
const HASHTAG_PATTERN = /#[\p{L}\p{N}_]+/gu;
const NESTED_STORY_KEYS = new Set(['attached_story', 'interesting_top_level_comments']);
const UFI_RENDERER_KEY = 'comet_ufi_summary_and_actions_renderer';

export function isFeedStory(node) {
  return node.__typename === 'Story'
    && typeof node.post_id === 'string'
    && (typeof node.creation_time === 'number' || node.comet_sections != null);
}

export function parseStory(node, capturedAt) {
  const text = readMessageText(node);
  const url = readPermalink(node);

  return {
    id: node.post_id,
    url,
    createdAt: readCreationTime(node),
    authors: readActors(node),
    target: readTarget(node),
    groupKey: url ? groupKeyFromUrl(url) : null,
    text: text.slice(0, MAX_TEXT_LENGTH),
    hashtags: extractHashtags(text),
    type: classifyStory(node),
    metrics: readFeedbackMetrics(node.comet_sections?.feedback ?? node),
    capturedAt,
  };
}

export function readStandaloneFeedback(node) {
  const postId = node[UFI_RENDERER_KEY]?.feedback?.subscription_target_id;

  if (typeof postId !== 'string') {
    return null;
  }

  const metrics = readFeedbackMetrics(node);

  return metrics ? { postId, metrics } : null;
}

export function readFeedbackMetrics(container) {
  const holder = findFirst(container, (value) => value[UFI_RENDERER_KEY]?.feedback != null, { skipKeys: NESTED_STORY_KEYS });

  if (!holder) {
    return null;
  }

  const feedback = holder[UFI_RENDERER_KEY].feedback;
  const reactionBreakdown = readReactionBreakdown(feedback.top_reactions);

  const reactions = findFirst(feedback, (value) => typeof value.reaction_count?.count === 'number')?.reaction_count.count
    ?? sumValues(reactionBreakdown);

  const comments = readCommentCount(feedback) ?? readCommentCount(holder) ?? 0;
  const shares = findFirst(feedback, (value) => typeof value.share_count?.count === 'number')?.share_count.count ?? 0;

  return { reactions, comments, shares, reactionBreakdown };
}

function readCommentCount(source) {
  const rendering = findFirst(
    source,
    (value) => typeof value.comment_rendering_instance?.comments?.total_count === 'number',
    { skipKeys: NESTED_STORY_KEYS },
  );

  if (rendering) {
    return rendering.comment_rendering_instance.comments.total_count;
  }

  return findFirst(source, (value) => typeof value.total_comment_count === 'number', { skipKeys: NESTED_STORY_KEYS })
    ?.total_comment_count;
}

function readReactionBreakdown(topReactions) {
  const breakdown = {};

  for (const edge of topReactions?.edges ?? []) {
    const count = edge?.reaction_count;

    if (typeof count !== 'number' || count <= 0) {
      continue;
    }

    const key = reactionKeyForId(edge.node?.id);
    breakdown[key] = (breakdown[key] ?? 0) + count;
  }

  return breakdown;
}

function readCreationTime(node) {
  const seconds = typeof node.creation_time === 'number'
    ? node.creation_time
    : findFirst(node.comet_sections, (value) => typeof value.creation_time === 'number', { skipKeys: NESTED_STORY_KEYS })
      ?.creation_time;

  return seconds ? seconds * 1000 : null;
}

function readPermalink(node) {
  if (typeof node.permalink_url === 'string') {
    return node.permalink_url;
  }

  return findFirst(node.comet_sections, (value) => typeof value.permalink_url === 'string', { skipKeys: NESTED_STORY_KEYS })
    ?.permalink_url ?? null;
}

function readActors(node) {
  const actors = Array.isArray(node.actors)
    ? node.actors
    : findFirst(node.comet_sections, (value) => Array.isArray(value.actors), { skipKeys: NESTED_STORY_KEYS })?.actors ?? [];

  return actors
    .filter((actor) => actor?.id != null)
    .map((actor) => ({ id: String(actor.id), name: actor.name ?? '', url: actor.url ?? null }));
}

function readTarget(node) {
  const target = node.to;

  if (target?.id == null) {
    return null;
  }

  return {
    id: String(target.id),
    name: target.name ?? '',
    isGroup: target.__typename === 'Group',
  };
}

function readMessageText(node) {
  const content = getPath(node, ['comet_sections', 'content', 'story']);
  const text = content?.message?.text
    ?? findFirst(content, (value) => typeof value.message?.text === 'string', { skipKeys: NESTED_STORY_KEYS })?.message.text
    ?? node.message?.text;

  return typeof text === 'string' ? text : '';
}

function extractHashtags(text) {
  const tags = text.match(HASHTAG_PATTERN) ?? [];

  return [...new Set(tags.map((tag) => tag.toLowerCase()))];
}

function classifyStory(node) {
  if (node.attached_story) {
    return PostType.SHARE;
  }

  const attachment = Array.isArray(node.attachments) ? node.attachments[0] : null;

  if (!attachment) {
    return PostType.TEXT;
  }

  const styled = attachment.styles?.attachment ?? {};
  const style = attachment.styles?.__typename ?? '';
  const media = attachment.media ?? styled.media;
  const mediaType = media?.__typename ?? '';
  const subattachmentCount = styled.all_subattachments?.count ?? attachment.all_subattachments?.count ?? 0;

  if (subattachmentCount > 1) {
    return PostType.ALBUM;
  }

  if (/Reel/.test(style)) {
    return PostType.REEL;
  }

  if (mediaType === 'Video' || /Video/.test(style)) {
    return PostType.VIDEO;
  }

  if (mediaType === 'Photo' || /Photo/.test(style)) {
    return PostType.PHOTO;
  }

  if (mediaType === 'Event' || /Event/.test(style)) {
    return PostType.EVENT;
  }

  if (/Poll|Question/.test(style)) {
    return PostType.POLL;
  }

  if (/Link|Share/.test(style) || styled.web_link || attachment.target?.__typename === 'ExternalUrl') {
    return PostType.LINK;
  }

  return PostType.OTHER;
}

function sumValues(record) {
  return Object.values(record).reduce((total, value) => total + value, 0);
}
