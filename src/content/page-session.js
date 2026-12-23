import { PostType } from '../shared/constants.js';
import { entityMatchesRoute, postBelongsToEntity } from '../shared/facebook/entity-matching.js';
import { extractGraphRecords, GraphRecordKind } from '../shared/facebook/graph-extractor.js';
import { readJsonPayloads } from '../shared/facebook/response-reader.js';

const MAX_PENDING_METRICS = 5000;
const MAX_POSTS_IN_MEMORY = 5000;
const MAX_COMMENTS_IN_MEMORY = 20000;

export class PageSession {
  #posts = new Map();
  #pendingMetrics = new Map();
  #comments = new Map();
  #entities = new Map();
  #pageCategories = new Map();
  #readLocale;
  #responsesParsed = 0;
  #lastCaptureAt = null;
  #revision = 0;

  constructor({ readLocale }) {
    this.#readLocale = readLocale;
  }

  get revision() {
    return this.#revision;
  }

  ingestText(text) {
    const capturedAt = Date.now();
    const context = { locale: this.#readLocale(), capturedAt };
    let changed = false;

    for (const payload of readJsonPayloads(text)) {
      for (const record of extractGraphRecords(payload, context)) {
        changed = this.#applyRecord(record) || changed;
      }
    }

    this.#responsesParsed += 1;

    if (changed) {
      this.#lastCaptureAt = capturedAt;
      this.#revision += 1;
    }

    return changed;
  }

  findEntity(route) {
    let match = null;

    for (const entity of this.#entities.values()) {
      if (entityMatchesRoute(entity, route) && (!match || entity.capturedAt > match.capturedAt)) {
        match = entity;
      }
    }

    return match ? this.#withCategory(match) : null;
  }

  entityById(entityId) {
    const entity = this.#entities.get(entityId);

    return entity ? this.#withCategory(entity) : null;
  }

  postsFor(entity) {
    return [...this.#posts.values()].filter((post) => postBelongsToEntity(post, entity));
  }

  commentsFor(posts) {
    const postIds = new Set(posts.map((post) => post.id));

    return [...this.#comments.values()].filter((comment) => postIds.has(comment.postId));
  }

  commentCountFor(postId) {
    let count = 0;

    for (const comment of this.#comments.values()) {
      if (comment.postId === postId) {
        count += 1;
      }
    }

    return count;
  }

  markCommentsCollected(postId, collectedAt = Date.now()) {
    const post = this.#posts.get(postId);

    if (!post) {
      return;
    }

    this.#posts.set(postId, { ...post, commentsCollectedAt: collectedAt });
    this.#revision += 1;
  }

  snapshot(entity) {
    const posts = entity ? this.postsFor(entity) : [...this.#posts.values()];

    return {
      posts,
      comments: this.commentsFor(posts),
      entities: [...this.#entities.values()],
      pageCategories: [...this.#pageCategories],
      responsesParsed: this.#responsesParsed,
    };
  }

  restore(snapshot) {
    for (const post of snapshot.posts ?? []) {
      this.#posts.set(post.id, post);
    }

    for (const comment of snapshot.comments ?? []) {
      this.#comments.set(comment.id, comment);
    }

    for (const entity of snapshot.entities ?? []) {
      this.#entities.set(entity.id, entity);
    }

    for (const [pageId, category] of snapshot.pageCategories ?? []) {
      this.#pageCategories.set(pageId, category);
    }

    this.#responsesParsed += snapshot.responsesParsed ?? 0;
    this.#revision += 1;
  }

  stats() {
    return {
      postsInMemory: this.#posts.size,
      commentsInMemory: this.#comments.size,
      responsesParsed: this.#responsesParsed,
      lastCaptureAt: this.#lastCaptureAt,
    };
  }

  reset() {
    this.#posts.clear();
    this.#pendingMetrics.clear();
    this.#comments.clear();
    this.#lastCaptureAt = null;
    this.#revision += 1;
  }

  #applyRecord(record) {
    switch (record.kind) {
      case GraphRecordKind.POST:
        return this.#applyPost(record.post);

      case GraphRecordKind.METRICS:
        return this.#applyMetrics(record.postId, record.metrics);

      case GraphRecordKind.COMMENT:
        return this.#applyComment(record.comment);

      case GraphRecordKind.ENTITY:
        return this.#applyEntity(record.entity);

      case GraphRecordKind.PAGE_CATEGORY:
        this.#pageCategories.set(record.pageId, record.category);

        return false;

      default:
        return false;
    }
  }

  #applyPost(incoming) {
    const existing = this.#posts.get(incoming.id);
    const pending = this.#pendingMetrics.get(incoming.id);

    const merged = existing ? mergePosts(existing, incoming) : { ...incoming };

    if (!merged.metrics && pending) {
      merged.metrics = pending;
    }

    this.#pendingMetrics.delete(incoming.id);

    if (!existing) {
      evictOldest(this.#posts, MAX_POSTS_IN_MEMORY);
    }

    this.#posts.set(merged.id, merged);

    return true;
  }

  #applyMetrics(postId, metrics) {
    const post = this.#posts.get(postId);

    if (post) {
      this.#posts.set(postId, { ...post, metrics });

      return true;
    }

    evictOldest(this.#pendingMetrics, MAX_PENDING_METRICS);
    this.#pendingMetrics.set(postId, metrics);

    return false;
  }

  #applyComment(incoming) {
    const existing = this.#comments.get(incoming.id);

    if (!existing) {
      evictOldest(this.#comments, MAX_COMMENTS_IN_MEMORY);
    }

    this.#comments.set(incoming.id, existing ? mergeComments(existing, incoming) : incoming);

    return true;
  }

  #applyEntity(incoming) {
    const existing = this.#entities.get(incoming.id);

    this.#entities.set(incoming.id, existing ? mergeEntities(existing, incoming) : incoming);

    return true;
  }

  #withCategory(entity) {
    if (entity.category || !entity.pageId) {
      return entity;
    }

    return { ...entity, category: this.#pageCategories.get(entity.pageId) ?? null };
  }
}

function evictOldest(map, limit) {
  if (map.size >= limit) {
    map.delete(map.keys().next().value);
  }
}

function mergePosts(existing, incoming) {
  return {
    ...existing,
    url: incoming.url ?? existing.url,
    createdAt: incoming.createdAt ?? existing.createdAt,
    authors: incoming.authors.length > 0 ? incoming.authors : existing.authors,
    target: incoming.target ?? existing.target,
    groupKey: incoming.groupKey ?? existing.groupKey,
    text: incoming.text || existing.text,
    hashtags: incoming.text ? incoming.hashtags : existing.hashtags,
    type: incoming.type === PostType.TEXT ? existing.type : incoming.type,
    metrics: incoming.metrics ?? existing.metrics,
  };
}

function mergeComments(existing, incoming) {
  return {
    ...existing,
    ...incoming,
    author: incoming.author.name ? incoming.author : existing.author,
    text: incoming.text || existing.text,
  };
}

function mergeEntities(existing, incoming) {
  return {
    ...existing,
    ...incoming,
    pageId: incoming.pageId ?? existing.pageId,
    slug: incoming.slug ?? existing.slug,
    category: incoming.category ?? existing.category,
    privacyText: incoming.privacyText ?? existing.privacyText,
    audience: incoming.audience ?? existing.audience,
  };
}
