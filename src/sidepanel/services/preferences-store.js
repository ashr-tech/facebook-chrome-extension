import { DateRange } from '../../shared/analytics/report-builder.js';
import { AUTO_SCROLL_BATCH_SIZES, COMMENT_RUN_POST_COUNTS } from '../../shared/constants.js';

const PREFERENCES_KEY = 'preferences';

export const ViewKey = Object.freeze({
  OVERVIEW: 'overview',
  ACTIVITY: 'activity',
  POSTS: 'posts',
  COMMENTS: 'comments',
  PEOPLE: 'people',
  GROWTH: 'growth',
});

const DEFAULT_PREFERENCES = Object.freeze({
  range: DateRange.ALL,
  batchSize: AUTO_SCROLL_BATCH_SIZES[1],
  commentPostCount: COMMENT_RUN_POST_COUNTS[1],
  view: ViewKey.OVERVIEW,
});

export class PreferencesStore {
  async load() {
    const stored = await chrome.storage.local.get(PREFERENCES_KEY);

    return { ...DEFAULT_PREFERENCES, ...stored[PREFERENCES_KEY] };
  }

  async save(preferences) {
    await chrome.storage.local.set({ [PREFERENCES_KEY]: preferences });
  }
}
