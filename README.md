# Page & Group Analytics for Facebook

A Chrome extension that analyzes the Facebook page or group open in the current tab. It reads the data Facebook already sends to your browser and turns it into engagement, activity, content and audience analytics in Chrome's side panel.

## Features

- **Overview**: average engagement per post (hero), posts, reactions, comments, shares, engagement rate against followers or members, posts per day, standout posts (most discussed, most reactions, most shared), engagement per day or week, content mix, reaction mix, top posts and top hashtags.
- **Activity**: when posts go out (busiest posting hour and day, posts per day, a weekday × hour posting heatmap) and what works (best hour and day for engagement, average engagement by publishing hour). When people comment: busiest comment hour and day, a weekday × hour comment heatmap, comments by hour, and how soon comments arrive after a post goes up.
- **Comments**: comments loaded, people commenting, questions, replies, words per comment and comments that tag someone; the most liked comments, common words (filler words and tagged names left out), emoji people use, questions people ask, and every comment with search, filters (questions • comments only • replies only), sorting and a link to open it on Facebook.
- **Posts**: every collected post with its author, weekday and time, plus search, format filter and sorting by engagement, reactions, comments, shares or date. **Details** on any post shows the full date, reaction breakdown, how it compares with the average post, and its loaded comments with who wrote them and how long after posting.
- **People**: top commenters on pages and groups (comments, posts commented on, reactions on their comments). Groups also show the most active and most engaging members. Pages show how many replies came from the page itself, which are left out of audience figures.
- **Growth**: follower or member count saved once per day, with change over time.
- **Date range** filter (all collected • 7 • 30 • 90 days) that scopes every number and chart.
- **Load more posts** scrolls the feed for you until the requested number of new posts has loaded, the feed ends, or 10 minutes pass.
- **Load comments** opens the top 5, 10, 25 or 50 most-discussed posts one after another in the same tab, scrolls through each comment list and opens reply threads, then returns to the page with everything it collected. Stop it at any time.
- **Export** the posts in the selected range as CSV (opens in Excel or Google Sheets), their loaded comments as a second CSV from the Comments tab, or the whole report as JSON.
- Every chart has a table view, keyboard navigation and tooltips. Light and dark mode follow your system setting.

## Install

1. Open `chrome://extensions` in Chrome 116 or newer.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose this folder (the one that contains `manifest.json`).
4. Pin the extension, open a Facebook page or group, and click the extension icon to open the side panel.

Tabs that were already open before installing are reached automatically. If the panel asks you to reload the tab, reload it once.

## How it works

Facebook's web app loads feed data as GraphQL responses. The extension reads those responses instead of the page's visible text, so it works in any Facebook language and gets exact values: post IDs, Unix timestamps, reaction totals, top reaction types, comment and share counts, post format, author and group. Comments carry their own timestamp, author and reaction count, and their ID names the post they belong to.

| Piece | File | Role |
| --- | --- | --- |
| Network hook | `src/injected/network-hook.js` | Runs in the page at `document_start` and forwards `/api/graphql/` responses that contain posts, comments or page/group headers. |
| Content script | `src/content/` | Parses responses and the page's embedded JSON, keeps posts and comments in memory per tab, detects the current page or group, runs auto-scroll and the comment loader, answers the side panel. |
| Parsers | `src/shared/facebook/` | Story, comment, page header and group header parsing, URL routing, and a locale-aware count parser (`107 jt`, `19,1 rb`, `1.2K`, `١٫٢ ألف`). |
| Analytics | `src/shared/analytics/` | Pure functions that turn posts and comments into the report shown in the panel, including word, emoji and question analysis. |
| Service worker | `src/background/` | Opens the side panel from the toolbar icon, saves the daily audience history, and steps a comment run from post to post. |
| Side panel | `src/sidepanel/` | Dashboard UI with SVG and HTML charts, no external libraries. |

During **Load comments**, the content script on each post scrolls the comment list and clicks "View replies" buttons. It finds them by their place in the page, not their wording, so it works in any language. The collected posts and comments travel between pages through `chrome.storage.session` and come back when the tab returns to the page.

Engagement is reactions + comments + shares. Engagement rate is average engagement per post divided by followers or members. Times use your computer's time zone.

## Privacy

- Nothing leaves your browser. The extension makes no network requests of its own.
- Collected posts and comments live only in the tab's memory and are cleared when the tab reloads or you press **Clear**. During **Load comments** they are also kept in `chrome.storage.session`, which lives in memory only, and are removed when the run ends or the tab closes.
- Only the daily follower or member count of pages and groups you open is stored, in `chrome.storage.local`.
- It runs only on `www.facebook.com` and `web.facebook.com`.

## Limitations

- Only posts that Facebook loads in the tab are analyzed. Scroll, or use **Load more posts**, to reach further back.
- Comment analytics use the comments that have been loaded: a few per post from the feed, plus every comment from posts processed by **Load comments** or opened by you. Comment counts on posts are always Facebook's full totals.
- **Load comments** stops at 500 comments or 3 minutes per post. It reads comments in Facebook's default "Most relevant" order, which can hide some comments Facebook treats as low quality.
- Common words and question detection are tuned for English and Indonesian.
- Facebook does not share when people react, so audience activity times come from comment times.
- The reaction mix adds up the top reaction types Facebook reports for each post, so it can be slightly below the reaction total.
- Large audiences are rounded by Facebook (for example `107M`). Group member counts are exact when Facebook provides them.
- Facebook changes its internal data format from time to time. Parsing is isolated in `src/shared/facebook/` so it can be updated in one place.

## Development

```bash
npm test
```

Runs the unit tests with Node's built-in test runner (Node 20 or newer, no dependencies). The fixtures in `tests/fixtures/` mirror the structure of Facebook's responses.

After changing files, click the reload icon on the extension card in `chrome://extensions`, then reload the Facebook tab.
