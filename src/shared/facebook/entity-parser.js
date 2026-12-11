import { AudienceKind, EntityKind } from '../constants.js';
import { parseCompactCount } from './count-parser.js';
import { findFirst, getPath } from './graph-walker.js';
import { groupKeyFromUrl, profileKeyFromUrl } from './route-parser.js';

const EXACT_COUNT_TOLERANCE = 0.06;

export function isProfileHeaderHolder(node) {
  return node.profile_header_renderer?.user?.id != null;
}

export function isGroupHeader(node) {
  return node.__typename === 'Group'
    && node.id != null
    && (node.group_member_profiles != null || node.privacy_info != null);
}

export function parseProfileHeader(holder, { locale, capturedAt }) {
  const user = holder.profile_header_renderer.user;
  const socialItems = readSocialContext(user);

  const audienceItem = socialItems.find((item) => item.kind === AudienceKind.FOLLOWERS)
    ?? socialItems.find((item) => item.kind === AudienceKind.FRIENDS)
    ?? socialItems[0]
    ?? null;

  const audienceKind = audienceItem?.kind ?? AudienceKind.FOLLOWERS;
  const pageId = user.delegate_page?.id ?? null;

  return {
    kind: pageId ? EntityKind.PAGE : EntityKind.PROFILE,
    id: String(user.id),
    pageId: pageId ? String(pageId) : null,
    name: user.name ?? '',
    url: user.url ?? null,
    slug: user.url ? profileKeyFromUrl(user.url) : null,
    category: readIntroCategory(user),
    privacyText: null,
    audience: audienceItem ? resolveAudience(audienceItem.text, null, audienceKind, locale) : null,
    source: 'graph',
    capturedAt,
  };
}

export function parseGroupHeader(group, { locale, capturedAt }) {
  const membersText = group.group_member_profiles?.formatted_count_text ?? null;
  const facepileCount = getPath(group, ['if_viewer_can_see_members_facepile_in_entity_header', 'facepile_profiles', 'count']);

  return {
    kind: EntityKind.GROUP,
    id: String(group.id),
    pageId: null,
    name: group.name ?? '',
    url: group.url ?? null,
    slug: group.url ? groupKeyFromUrl(group.url) : null,
    category: null,
    privacyText: group.privacy_info?.title?.text ?? null,
    audience: membersText ? resolveAudience(membersText, facepileCount, AudienceKind.MEMBERS, locale) : null,
    source: 'graph',
    capturedAt,
  };
}

export function resolveAudience(text, exactCandidate, kind, locale) {
  const parsed = parseCompactCount(text, locale);

  if (!parsed) {
    return null;
  }

  const exactMatches = typeof exactCandidate === 'number'
    && Math.abs(exactCandidate - parsed.value) <= parsed.value * EXACT_COUNT_TOLERANCE;

  return {
    kind,
    count: exactMatches ? exactCandidate : parsed.value,
    exact: exactMatches || !parsed.compact,
    text,
  };
}

function readSocialContext(user) {
  const content = user.profile_social_context?.content
    ?? findFirst(user, (value) => Array.isArray(value.profile_social_context?.content))?.profile_social_context.content
    ?? [];

  return content
    .map((item) => ({ text: item?.text?.text ?? '', uri: item?.uri ?? '' }))
    .filter((item) => /\d/.test(item.text))
    .map((item) => ({ ...item, kind: audienceKindFromUri(item.uri) }));
}

function audienceKindFromUri(uri) {
  if (/\/followers/.test(uri)) {
    return AudienceKind.FOLLOWERS;
  }

  if (/\/friends(?:\/|$|\?)/.test(uri)) {
    return AudienceKind.FRIENDS;
  }

  return null;
}

function readIntroCategory(user) {
  const item = findFirst(user, (value) => value.profile_field_type === 'category' && typeof value.short_title?.text === 'string');

  return item?.short_title.text ?? null;
}
