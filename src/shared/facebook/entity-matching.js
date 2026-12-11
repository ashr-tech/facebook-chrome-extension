import { EntityKind, RouteKind } from '../constants.js';
import { profileKeyFromUrl } from './route-parser.js';

export function entityMatchesRoute(entity, route) {
  if (route.kind === RouteKind.NONE || !route.key) {
    return false;
  }

  const isGroupEntity = entity.kind === EntityKind.GROUP;

  if (isGroupEntity !== (route.kind === RouteKind.GROUP)) {
    return false;
  }

  return entityKeys(entity).has(route.key);
}

export function postBelongsToEntity(post, entity) {
  const keys = entityKeys(entity);

  if (entity.kind === EntityKind.GROUP) {
    return keys.has(post.target?.id) || keys.has(post.groupKey);
  }

  if (keys.has(post.target?.id)) {
    return true;
  }

  return post.authors.some((author) => actorMatchesKeys(author, keys));
}

export function isEntityActor(actor, entity) {
  return actor != null && entity != null && actorMatchesKeys(actor, entityKeys(entity));
}

function actorMatchesKeys(actor, keys) {
  return keys.has(actor.id) || keys.has(actor.url ? profileKeyFromUrl(actor.url) : null);
}

function entityKeys(entity) {
  return new Set([entity.id, entity.pageId, entity.slug].filter(Boolean).map((key) => String(key).toLowerCase()));
}
