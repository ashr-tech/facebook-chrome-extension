import { FACEBOOK_HOSTS, RouteKind } from '../constants.js';

const NO_ROUTE = Object.freeze({ kind: RouteKind.NONE, key: null });

const RESERVED_ROOT_SEGMENTS = new Set([
  'ads', 'ajax', 'api', 'bookmarks', 'business', 'business_help', 'dialog', 'events', 'friends', 'fundraisers',
  'gaming', 'groups', 'hashtag', 'help', 'home.php', 'jobs', 'l.php', 'legal', 'live', 'login', 'login.php',
  'marketplace', 'me', 'media', 'memories', 'messages', 'notifications', 'onthisday', 'permalink.php',
  'photo', 'photo.php', 'plugins', 'policies', 'privacy', 'reel', 'reels', 'saved', 'search', 'settings',
  'sharer', 'sharer.php', 'stories', 'story.php', 'terms', 'video.php', 'watch',
]);

const RESERVED_GROUP_SEGMENTS = new Set([
  'category', 'create', 'discover', 'feed', 'joins', 'notifications', 'search', 'your_groups',
]);

const TRAILING_ID = /(\d{6,})$/;

export function parseFacebookRoute(href) {
  const url = toFacebookUrl(href);

  if (!url) {
    return NO_ROUTE;
  }

  const segments = pathSegments(url);
  const [first, second, third] = segments;

  if (first === 'groups') {
    return second && !RESERVED_GROUP_SEGMENTS.has(second) ? { kind: RouteKind.GROUP, key: second } : NO_ROUTE;
  }

  if (first === 'profile.php') {
    const id = url.searchParams.get('id');

    return id ? { kind: RouteKind.PROFILE, key: id } : NO_ROUTE;
  }

  if ((first === 'people' || first === 'pages') && third) {
    return { kind: RouteKind.PROFILE, key: third };
  }

  if (first === 'p' && second) {
    return { kind: RouteKind.PROFILE, key: TRAILING_ID.exec(second)?.[1] ?? second };
  }

  if (!first || RESERVED_ROOT_SEGMENTS.has(first) || first === 'people' || first === 'pages' || first === 'p') {
    return NO_ROUTE;
  }

  return { kind: RouteKind.PROFILE, key: first };
}

export function profileKeyFromUrl(href) {
  const route = parseFacebookRoute(href);

  return route.kind === RouteKind.PROFILE ? route.key : null;
}

export function groupKeyFromUrl(href) {
  const route = parseFacebookRoute(href);

  return route.kind === RouteKind.GROUP ? route.key : null;
}

function toFacebookUrl(href) {
  try {
    const url = new URL(href);

    return FACEBOOK_HOSTS.includes(url.hostname) ? url : null;
  } catch {
    return null;
  }
}

function pathSegments(url) {
  return url.pathname
    .split('/')
    .filter(Boolean)
    .map((segment) => safeDecode(segment).toLowerCase());
}

function safeDecode(segment) {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}
