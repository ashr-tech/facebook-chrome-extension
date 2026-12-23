import { buildReport } from '../shared/analytics/report-builder.js';
import { selectCommentTargets } from '../shared/collection/comment-targets.js';
import { CommentRunStatus, MessageType, RouteKind } from '../shared/constants.js';
import { CommentRunStore, commentRunKeyFor, isCommentRunActive } from '../shared/storage/comment-run-store.js';
import { HistoryStore, historyKeyFor } from '../shared/storage/history-store.js';
import { chartRegistry } from './charts/chart-registry.js';
import { tooltip } from './charts/tooltip.js';
import { PreferencesStore, ViewKey } from './services/preferences-store.js';
import { exportCommentsCsv, exportPostsCsv, exportReportJson } from './services/report-export.js';
import { TabBridge, isFacebookUrl } from './services/tab-bridge.js';
import { captureFocus, h, replaceContent, restoreFocus } from './utils/dom.js';
import { activityView } from './views/activity-view.js';
import { COMMENTS_PAGE_SIZE, CommentFilter, CommentSort, commentsView } from './views/comments-view.js';
import { collectionPanel, entityHeader, footer, rangeFilter, viewTabs } from './views/dashboard-chrome.js';
import { growthView } from './views/growth-view.js';
import { overviewView } from './views/overview-view.js';
import { peopleView } from './views/people-view.js';
import { ALL_TYPES, POSTS_PAGE_SIZE, PostSort, postsView } from './views/posts-view.js';
import { detectingView, loadingView, noRouteView, notFacebookView, unreachableView } from './views/status-views.js';

const REFRESH_THROTTLE_MS = 800;
const SELECT_INTERACTION_GRACE_MS = 4000;

const PanelStatus = Object.freeze({
  LOADING: 'loading',
  NOT_FACEBOOK: 'not-facebook',
  NO_ROUTE: 'no-route',
  DETECTING: 'detecting',
  UNREACHABLE: 'unreachable',
  READY: 'ready',
});

const DASHBOARD_VIEWS = Object.freeze([
  { key: ViewKey.OVERVIEW, label: 'Overview' },
  { key: ViewKey.ACTIVITY, label: 'Activity' },
  { key: ViewKey.POSTS, label: 'Posts' },
  { key: ViewKey.COMMENTS, label: 'Comments' },
  { key: ViewKey.PEOPLE, label: 'People' },
  { key: ViewKey.GROWTH, label: 'Growth' },
]);

const DEFAULT_POSTS_QUERY = Object.freeze({
  search: '',
  type: ALL_TYPES,
  sort: PostSort.ENGAGEMENT,
  limit: POSTS_PAGE_SIZE,
});

const DEFAULT_COMMENTS_QUERY = Object.freeze({
  search: '',
  filter: CommentFilter.ALL,
  sort: CommentSort.REACTIONS,
  limit: COMMENTS_PAGE_SIZE,
});

const EMPTY_LIST = Object.freeze([]);

export class SidePanelController {
  #root;
  #bridge = new TabBridge((revision) => this.#handleRemoteChange(revision));
  #preferencesStore = new PreferencesStore();
  #historyStore = new HistoryStore();
  #commentRunStore = new CommentRunStore();
  #preferences = null;
  #windowId = null;
  #tabId = null;
  #status = PanelStatus.LOADING;
  #tabState = null;
  #report = null;
  #history = [];
  #historyEntityId = null;
  #commentRun = null;
  #postsQuery = { ...DEFAULT_POSTS_QUERY };
  #commentsQuery = { ...DEFAULT_COMMENTS_QUERY };
  #refreshToken = 0;
  #refreshTimer = null;
  #deferredRenderTimer = null;
  #selectInteractionAt = 0;

  #actions = {
    startAutoScroll: () => this.#sendToTab({ type: MessageType.START_AUTO_SCROLL, batchSize: this.#preferences.batchSize }),
    stopAutoScroll: () => this.#sendToTab({ type: MessageType.STOP_AUTO_SCROLL }),
    resetCollection: () => this.#sendToTab({ type: MessageType.RESET_COLLECTION }),
    setBatchSize: (batchSize) => this.#updatePreferences({ batchSize }),
    startCommentRun: () => this.#sendToTab({ type: MessageType.START_COMMENT_RUN, postCount: this.#preferences.commentPostCount }),
    stopCommentRun: () => this.#stopCommentRun(),
    setCommentPostCount: (commentPostCount) => this.#updatePreferences({ commentPostCount }),
    exportCsv: () => exportPostsCsv({ entity: this.#tabState.entity, report: this.#report }),
    exportCommentsCsv: () => exportCommentsCsv({ entity: this.#tabState.entity, report: this.#report }),
    exportJson: () => exportReportJson({
      entity: this.#tabState.entity,
      report: this.#report,
      history: this.#history,
      sourceUrl: this.#tabState.url,
    }),
  };

  constructor(root) {
    this.#root = root;
  }

  async start() {
    this.#render();
    this.#trackSelectInteractions();

    this.#preferences = await this.#preferencesStore.load();
    this.#windowId = (await chrome.windows.getCurrent()).id;

    chrome.tabs.onActivated.addListener(({ tabId, windowId }) => {
      if (windowId === this.#windowId) {
        this.#selectTab(tabId);
      }
    });

    chrome.tabs.onUpdated.addListener((tabId, changeInfo) => this.#handleTabUpdated(tabId, changeInfo));
    chrome.storage.onChanged.addListener((changes, areaName) => this.#handleStorageChange(changes, areaName));

    const [activeTab] = await chrome.tabs.query({ active: true, windowId: this.#windowId });

    this.#selectTab(activeTab?.id ?? null);
  }

  #selectTab(tabId) {
    this.#tabId = tabId;
    this.#tabState = null;
    this.#commentRun = null;
    this.#postsQuery = { ...DEFAULT_POSTS_QUERY };
    this.#commentsQuery = { ...DEFAULT_COMMENTS_QUERY };

    if (tabId === null) {
      this.#bridge.disconnect();
    } else {
      this.#bridge.connect(tabId);
    }

    this.#refresh();
  }

  #handleTabUpdated(tabId, changeInfo) {
    if (tabId !== this.#tabId) {
      return;
    }

    if (changeInfo.status === 'complete') {
      this.#bridge.connect(tabId);
      this.#refresh();

      return;
    }

    if (changeInfo.url || changeInfo.status === 'loading') {
      this.#scheduleRefresh();
    }
  }

  #handleRemoteChange(revision) {
    if (revision !== this.#tabState?.revision) {
      this.#scheduleRefresh();
    }
  }

  #handleStorageChange(changes, areaName) {
    if (areaName === 'session') {
      this.#handleCommentRunChange(changes[commentRunKeyFor(this.#tabId)]);

      return;
    }

    if (areaName !== 'local' || !this.#historyEntityId) {
      return;
    }

    const change = changes[historyKeyFor(this.#historyEntityId)];

    if (change) {
      this.#history = change.newValue ?? [];
      this.#render();
    }
  }

  #handleCommentRunChange(change) {
    if (!change) {
      return;
    }

    this.#commentRun = change.newValue ?? null;

    if (this.#commentRun?.status === CommentRunStatus.FINISHED) {
      this.#scheduleRefresh();
    }

    this.#render();
  }

  #scheduleRefresh() {
    if (this.#refreshTimer !== null) {
      return;
    }

    this.#refreshTimer = setTimeout(() => {
      this.#refreshTimer = null;
      this.#refresh();
    }, REFRESH_THROTTLE_MS);
  }

  async #refresh() {
    const token = ++this.#refreshToken;
    const tabId = this.#tabId;

    const [{ status, tabState }, commentRun] = await Promise.all([
      this.#loadTabState(tabId),
      tabId === null ? null : this.#commentRunStore.loadRun(tabId),
    ]);

    if (token !== this.#refreshToken) {
      return;
    }

    this.#commentRun = commentRun;

    if (this.#isWaitingForCommentRunPage(status)) {
      this.#render();

      return;
    }

    const entityId = tabState?.entity?.id ?? null;

    if (entityId && entityId !== this.#historyEntityId) {
      const history = await this.#historyStore.load(entityId);

      if (token !== this.#refreshToken) {
        return;
      }

      this.#history = history;
      this.#historyEntityId = entityId;
    }

    this.#status = status;
    this.#tabState = tabState;
    this.#rebuildReport();
    this.#render();
  }

  async #loadTabState(tabId) {
    if (tabId === null) {
      return { status: PanelStatus.NOT_FACEBOOK, tabState: null };
    }

    const tab = await chrome.tabs.get(tabId).catch(() => null);

    if (!tab || !isFacebookUrl(tab.url)) {
      return { status: PanelStatus.NOT_FACEBOOK, tabState: null };
    }

    try {
      const tabState = await this.#bridge.request(tabId, { type: MessageType.GET_TAB_STATE });

      if (!this.#bridge.isConnected) {
        this.#bridge.connect(tabId);
      }

      if (tabState.entity) {
        return { status: PanelStatus.READY, tabState };
      }

      return { status: tabState.route.kind === RouteKind.NONE ? PanelStatus.NO_ROUTE : PanelStatus.DETECTING, tabState };
    } catch {
      return { status: tab.status === 'loading' ? PanelStatus.LOADING : PanelStatus.UNREACHABLE, tabState: null };
    }
  }

  #isWaitingForCommentRunPage(status) {
    return isCommentRunActive(this.#commentRun) && status !== PanelStatus.READY && this.#status === PanelStatus.READY;
  }

  #rebuildReport() {
    const entity = this.#tabState?.entity;

    this.#report = entity
      ? buildReport({ entity, posts: this.#tabState.posts, comments: this.#tabState.comments, range: this.#preferences.range })
      : null;
  }

  async #sendToTab(message) {
    try {
      await this.#bridge.request(this.#tabId, message);
    } catch {
      this.#status = PanelStatus.UNREACHABLE;
      this.#render();

      return;
    }

    this.#refresh();
  }

  async #stopCommentRun() {
    await chrome.runtime.sendMessage({ type: MessageType.STOP_COMMENT_RUN, tabId: this.#tabId });

    this.#refresh();
  }

  #updatePreferences(patch) {
    this.#preferences = { ...this.#preferences, ...patch };
    this.#preferencesStore.save(this.#preferences);

    if ('range' in patch) {
      this.#rebuildReport();
    }

    this.#render();
  }

  #updatePostsQuery(patch) {
    this.#postsQuery = { ...this.#postsQuery, ...patch };
    this.#render();
  }

  #updateCommentsQuery(patch) {
    this.#commentsQuery = { ...this.#commentsQuery, ...patch };
    this.#render();
  }

  #trackSelectInteractions() {
    const markInteraction = (event) => {
      if (event.target instanceof HTMLSelectElement) {
        this.#selectInteractionAt = Date.now();
      }
    };

    this.#root.addEventListener('pointerdown', markInteraction);
    this.#root.addEventListener('keydown', markInteraction);
    this.#root.addEventListener('change', () => {
      this.#selectInteractionAt = 0;
    });
  }

  #isChoosingFromSelect() {
    const active = document.activeElement;

    return active instanceof HTMLSelectElement
      && this.#root.contains(active)
      && Date.now() - this.#selectInteractionAt < SELECT_INTERACTION_GRACE_MS;
  }

  #render() {
    clearTimeout(this.#deferredRenderTimer);

    if (this.#isChoosingFromSelect()) {
      this.#deferredRenderTimer = setTimeout(() => this.#render(), SELECT_INTERACTION_GRACE_MS);

      return;
    }

    const focus = captureFocus(this.#root);

    tooltip.hide();
    chartRegistry.clear();

    replaceContent(this.#root, this.#buildContent());
    restoreFocus(this.#root, focus);
  }

  #buildContent() {
    const reloadTab = () => chrome.tabs.reload(this.#tabId);

    switch (this.#status) {
      case PanelStatus.NOT_FACEBOOK:
        return notFacebookView();

      case PanelStatus.NO_ROUTE:
        return noRouteView();

      case PanelStatus.DETECTING:
        return detectingView({ onReload: reloadTab });

      case PanelStatus.UNREACHABLE:
        return unreachableView({ onReload: reloadTab });

      case PanelStatus.READY:
        return this.#buildDashboard();

      default:
        return loadingView();
    }
  }

  #buildDashboard() {
    const { entity, posts, autoScroll, collection, commentTask } = this.#tabState;
    const comments = this.#tabState.comments ?? EMPTY_LIST;
    const activeView = DASHBOARD_VIEWS.some((view) => view.key === this.#preferences.view) ? this.#preferences.view : ViewKey.OVERVIEW;

    return [
      entityHeader(entity),
      collectionPanel({
        postCount: posts.length,
        commentCount: comments.length,
        commentTargetCount: selectCommentTargets(posts, comments, Infinity).length,
        autoScroll,
        commentRun: this.#commentRun,
        commentTask: commentTask ?? null,
        batchSize: this.#preferences.batchSize,
        commentPostCount: this.#preferences.commentPostCount,
        actions: this.#actions,
      }),
      rangeFilter({ range: this.#preferences.range, report: this.#report, onSelect: (range) => this.#updatePreferences({ range }) }),
      viewTabs({ views: DASHBOARD_VIEWS, active: activeView, onSelect: (view) => this.#updatePreferences({ view }) }),
      h(
        'div',
        { class: 'view', id: 'view-panel', role: 'tabpanel', 'aria-labelledby': `tab-${activeView}` },
        this.#buildActiveView(activeView, entity),
      ),
      footer(collection),
    ];
  }

  #buildActiveView(view, entity) {
    const report = this.#report;

    switch (view) {
      case ViewKey.ACTIVITY:
        return activityView({ report });

      case ViewKey.POSTS:
        return postsView({ report, entity, query: this.#postsQuery, onQueryChange: (patch) => this.#updatePostsQuery(patch) });

      case ViewKey.COMMENTS:
        return commentsView({
          report,
          query: this.#commentsQuery,
          onQueryChange: (patch) => this.#updateCommentsQuery(patch),
          onExport: this.#actions.exportCommentsCsv,
        });

      case ViewKey.PEOPLE:
        return peopleView({ report, entity });

      case ViewKey.GROWTH:
        return growthView({ entity, history: this.#historyEntityId === entity.id ? this.#history : [] });

      default:
        return overviewView({ report, entity, range: this.#preferences.range });
    }
  }
}
