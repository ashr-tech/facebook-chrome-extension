# Page & Group Analytics for Facebook

![Page & Group Analytics for Facebook](docs/banner.png)

A Chrome extension that analyzes the Facebook page or group open in the current tab. It reads the data Facebook already sends to your browser and turns it into engagement, activity, content and audience analytics in Chrome's side panel.

It works in every Facebook language, needs no account or API key of its own, and keeps what it collects in your browser.

## Contents

- [Features](#features)
- [Requirements](#requirements)
- [Install](#install)
- [Usage](#usage)
- [Exports](#exports)
- [How it works](#how-it-works)
- [Permissions](#permissions)
- [Privacy](#privacy)
- [Limitations](#limitations)
- [Troubleshooting](#troubleshooting)
- [Project structure](#project-structure)
- [Development](#development)
- [Responsible use](#responsible-use)
- [Name and trademarks](#name-and-trademarks)
- [License](#license)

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
- **Export** the posts in the selected range as CSV (opens in Excel or Google Sheets), their loaded comments as a second CSV, or the whole report as JSON.
- Every chart has a table view, keyboard navigation and tooltips. Light and dark mode follow your system setting.

## Requirements

- Google Chrome 116 or newer.
- A Facebook account signed in on `www.facebook.com` or `web.facebook.com`.
- Node.js 20 or newer, only if you want to run the tests.

## Install

1. Get the code. Either clone it:

   ```bash
   git clone https://github.com/ashr-tech/facebook-chrome-extension.git
   ```

   or, on GitHub, click **Code** → **Download ZIP** and unzip it.

2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and choose the folder that contains `manifest.json`.
5. Pin the extension, open a Facebook page or group, and click the extension icon to open the side panel.

Tabs that were already open before installing are reached automatically. If the panel says **Reload this tab to start**, reload it once.

### Update

1. Run `git pull` in the folder, or download the ZIP again and replace the folder's contents.
2. Click the reload icon on the extension card in `chrome://extensions`.
3. Reload any open Facebook tabs.

## Usage

1. **Open a page or group.** For example `facebook.com/yourpage` or `facebook.com/groups/yourgroup`. The home feed, Watch, Marketplace and other Facebook sections are not analyzed.
2. **Open the panel.** Click the extension icon. The panel names the page or group, and starts collecting the posts Facebook has loaded.
3. **Collect more posts.** Scroll the feed yourself, or pick **+25**, **+50**, **+100** or **+250 posts** and press **Load more posts**. Press **Stop loading** to end early.
4. **Collect comments.** Pick **Top 5**, **10**, **25** or **50 posts** and press **Load comments**. The tab opens each of the most-discussed posts in turn and comes back to the page when it is done. Leave the tab alone while it runs, or press **Stop loading comments** to end early.
5. **Pick a date range.** Choose all collected posts, or the last 7, 30 or 90 days. Every tab, chart and export follows it.
6. **Read the tabs.** Overview, Activity, Posts, Comments, People and Growth. Each chart has a **Table** button that shows its numbers.
7. **Export.** Use **Export posts CSV**, **Export comments CSV** or **Export JSON** in the collection card.

Collected posts belong to the tab. Reloading the tab, or pressing **Clear**, starts over. The panel remembers your date range, batch sizes and last tab.

## Exports

Files are named `fb-analytics-<page>-<contents>-<YYYYMMDD-HHmm>.<csv|json>`, for example `fb-analytics-acme-posts-20261229-1405.csv`.

CSV files are UTF-8 with a byte order mark, so Excel shows every language correctly. Text that starts with `=`, `+`, `-`, `@`, a tab or a line break is prefixed with `'`, so spreadsheets never run it as a formula. Times are in UTC, in ISO 8601 format.

### Posts CSV

One row per post in the selected date range.

| Column | Contents |
| --- | --- |
| `post_id` | Facebook's post ID |
| `url` | Link to the post |
| `created_at` | When the post was published |
| `author_name`, `author_id`, `author_url` | Who posted it |
| `type` | `text`, `photo`, `album`, `video`, `reel`, `link`, `share`, `event`, `poll` or `other` |
| `reactions`, `comments`, `shares` | Facebook's totals for the post |
| `engagement` | Reactions + comments + shares |
| `comments_loaded` | Comments of this post the extension has collected |
| `reactions_like` … `reactions_angry`, `reactions_other` | Reactions by type: like, love, care, haha, wow, sad, angry and other |
| `hashtags` | Hashtags in the post, separated by spaces |
| `text` | The post's text, up to 2,000 characters |

### Comments CSV

One row per collected comment or reply, for the posts in the selected date range.

| Column | Contents |
| --- | --- |
| `comment_id`, `post_id` | The comment and the post it belongs to |
| `comment_url` | Link that opens the comment on Facebook |
| `created_at` | When it was written |
| `author_name`, `author_id`, `author_url` | Who wrote it |
| `is_reply` | `1` for a reply to another comment, `0` for a comment on the post |
| `reactions`, `replies` | Reactions on the comment and replies to it |
| `mentions` | People tagged in it, separated by `; ` |
| `post_text` | The first 200 characters of the post |
| `text` | The comment's text |

### JSON report

The whole report for the selected date range: `generatedAt`, `sourceUrl`, `entity` (the page or group), `range`, `window`, `coverage`, `summary` (totals, averages, engagement rate, best and busiest times), `highlights`, `commentActivity`, `commentInsights`, `commenters`, `contentTypes`, `reactionMix`, `hashtags`, `authors`, `timeline`, `audienceHistory` and every `posts` entry with its loaded comments.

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

### How the numbers are worked out

- **Engagement** is reactions + comments + shares.
- **Engagement rate** is average engagement per post divided by followers or members.
- **Best hour and day** compare the average engagement of posts published at each hour or weekday. **Busiest** counts posts or comments.
- **Comment speed** is the time between a post going up and each of its loaded comments.
- **Growth** compares the follower or member count saved on each day you opened the page or group.
- Times use your computer's time zone in the panel, and UTC in exports.

## Permissions

| Permission | Why it is needed |
| --- | --- |
| `sidePanel` | Shows the dashboard in Chrome's side panel. |
| `storage` | Saves the daily audience history and panel preferences in `chrome.storage.local`, and carries a **Load comments** run between page loads in `chrome.storage.session`. |
| `scripting` | Reaches Facebook tabs that were already open when the extension was installed or updated, so they do not need a reload. |
| `www.facebook.com`, `web.facebook.com` | Reads the data Facebook sends to those pages. The extension runs nowhere else. |

## Privacy

- Nothing leaves your browser. The extension makes no network requests of its own and has no server.
- Collected posts and comments live only in the tab's memory and are cleared when the tab reloads or you press **Clear**. During **Load comments** they are also kept in `chrome.storage.session`, which lives in memory only, and are removed when the run ends or the tab closes.
- Only the daily follower or member count of pages and groups you open, and your panel preferences, are stored, in `chrome.storage.local`. Removing the extension deletes them.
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

## Troubleshooting

| What you see | What to do |
| --- | --- |
| **Reload this tab to start** | The tab was open before the extension was installed or updated. Reload it once. |
| **Choose a page or group** | The tab shows Facebook, but not a page or group: for example the home feed, Watch, Marketplace or a single photo. Open the page or group itself. |
| **Reading this page** stays on | Facebook has not sent the page details yet. Scroll a little, or reload the tab. |
| No posts after opening a page | Scroll the feed a little so Facebook loads posts, or press **Load more posts**. |
| **Load more posts** stops early | It stops when the feed ends, when no new posts arrive for a while, or after 10 minutes. Press it again to continue. |
| **Load comments** skips comments | It stops at 500 comments or 3 minutes per post, and only sees comments in Facebook's "Most relevant" order. |
| "Extension context invalidated" in the tab's console | The extension was reloaded while the tab was open. Reload the Facebook tab. |
| Numbers changed after a reload | Collected posts are kept per tab and start over when the tab reloads. Export first if you need them. |

## Project structure

```text
.
├── manifest.json              Extension manifest (Manifest V3)
├── icons/                     Toolbar and store icons
├── docs/                      Images for this README
├── src/
│   ├── injected/              Network hook that runs inside the Facebook page
│   ├── content/               Content script: collection, auto-scroll, comment loader
│   ├── background/            Service worker and Load comments coordinator
│   ├── shared/
│   │   ├── facebook/          Response parsers, URL routing, count parsing
│   │   ├── analytics/         Report and comment insights
│   │   ├── collection/        Choosing posts for Load comments
│   │   ├── export/            CSV writers
│   │   └── storage/           Audience history and comment run stores
│   └── sidepanel/             Dashboard: views, charts, styles
└── tests/                     Unit tests and response fixtures
```

## Development

```bash
npm test
```

Runs the unit tests with Node's built-in test runner (Node 20 or newer, no dependencies). The fixtures in `tests/fixtures/` mirror the structure of Facebook's responses.

After changing files, click the reload icon on the extension card in `chrome://extensions`, then reload the Facebook tab.

Where to look when debugging:

- **Side panel**: right-click inside the panel and choose **Inspect**.
- **Service worker**: click **service worker** on the extension card in `chrome://extensions`.
- **Content script and network hook**: open DevTools on the Facebook tab.

## Responsible use

Use the extension on pages and groups you manage, or have a right to study. Exports can contain names, profile links and comments of real people: follow Facebook's terms and the privacy laws that apply to you when you store or share them.

## Name and trademarks

Facebook and Meta are trademarks of Meta Platforms, Inc. This project is not affiliated with, endorsed by or sponsored by Meta.

The license lets you use, change and share the code, but not the names of its authors. The names Ashr Technology and its contributors may not be used to endorse or promote products built from this code without written permission.

## License

[BSD 3-Clause](LICENSE) • Copyright (c) 2026, Ashr Technology
