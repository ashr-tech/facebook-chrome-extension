import { toDayKey } from '../time.js';

const ENTITIES_KEY = 'entities';
const HISTORY_KEY_PREFIX = 'history:';
const MAX_POINTS_PER_ENTITY = 730;

export function historyKeyFor(entityId) {
  return `${HISTORY_KEY_PREFIX}${entityId}`;
}

export class HistoryStore {
  #storage;
  #writeQueue = Promise.resolve();

  constructor(storage = chrome.storage.local) {
    this.#storage = storage;
  }

  record(entity, recordedAt = Date.now()) {
    const write = this.#writeQueue.then(() => this.#write(entity, recordedAt));

    this.#writeQueue = write.catch((error) => {
      console.error('[FB Analytics] Could not save audience history.', error);
    });

    return write;
  }

  async load(entityId) {
    const key = historyKeyFor(entityId);
    const stored = await this.#storage.get(key);

    return stored[key] ?? [];
  }

  async listEntities() {
    const stored = await this.#storage.get(ENTITIES_KEY);

    return Object.values(stored[ENTITIES_KEY] ?? {});
  }

  async #write(entity, recordedAt) {
    if (!entity?.id || typeof entity.audience?.count !== 'number') {
      return;
    }

    const key = historyKeyFor(entity.id);
    const stored = await this.#storage.get([key, ENTITIES_KEY]);
    const day = toDayKey(recordedAt);

    const point = {
      day,
      count: entity.audience.count,
      exact: entity.audience.exact,
      kind: entity.audience.kind,
      recordedAt,
    };

    const points = (stored[key] ?? []).filter((existing) => existing.day !== day);
    points.push(point);
    points.sort((left, right) => left.day.localeCompare(right.day));

    const entities = {
      ...(stored[ENTITIES_KEY] ?? {}),
      [entity.id]: {
        id: entity.id,
        kind: entity.kind,
        name: entity.name,
        url: entity.url,
        lastSeenAt: recordedAt,
      },
    };

    await this.#storage.set({
      [key]: points.slice(-MAX_POINTS_PER_ENTITY),
      [ENTITIES_KEY]: entities,
    });
  }
}
