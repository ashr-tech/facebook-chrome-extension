import { AudienceKind, EntityKind, RouteKind } from '../shared/constants.js';
import { resolveAudience } from '../shared/facebook/entity-parser.js';

const TITLE_SUFFIX = /\s*\|\s*Facebook\s*$/i;
const NOTIFICATION_PREFIX = /^\(\d+\+?\)\s*/;
const MAX_AUDIENCE_TEXT_LENGTH = 60;

export function readDomEntity(route, locale) {
  const name = readTitleName();

  if (!name) {
    return null;
  }

  const isGroup = route.kind === RouteKind.GROUP;
  const audienceKind = isGroup ? AudienceKind.MEMBERS : AudienceKind.FOLLOWERS;
  const audienceText = readAudienceText(isGroup ? '/members' : '/followers');

  return {
    kind: isGroup ? EntityKind.GROUP : EntityKind.PROFILE,
    id: route.key,
    pageId: null,
    name,
    url: canonicalUrl(route),
    slug: route.key,
    category: null,
    privacyText: null,
    audience: audienceText ? resolveAudience(audienceText, null, audienceKind, locale) : null,
    source: 'dom',
    capturedAt: Date.now(),
  };
}

function readTitleName() {
  const title = document.title.replace(NOTIFICATION_PREFIX, '').replace(TITLE_SUFFIX, '').trim();

  return title && title.toLowerCase() !== 'facebook' ? title : null;
}

function readAudienceText(pathFragment) {
  for (const anchor of document.querySelectorAll(`a[href*="${pathFragment}"]`)) {
    const text = anchor.textContent?.trim() ?? '';

    if (/\d/.test(text) && text.length <= MAX_AUDIENCE_TEXT_LENGTH) {
      return text;
    }
  }

  return null;
}

function canonicalUrl(route) {
  if (route.kind === RouteKind.GROUP) {
    return `${location.origin}/groups/${route.key}/`;
  }

  return /^\d+$/.test(route.key) ? `${location.origin}/profile.php?id=${route.key}` : `${location.origin}/${route.key}`;
}
