import { postsToCsv } from '../../shared/export/posts-csv.js';

const UTF8_BOM = '\uFEFF';
const FALLBACK_NAME = 'facebook';

export function exportPostsCsv({ entity, report }) {
  downloadFile(exportFileName(entity, 'csv'), `${UTF8_BOM}${postsToCsv(report.posts)}`, 'text/csv;charset=utf-8');
}

export function exportReportJson({ entity, report, history, sourceUrl }) {
  const exportDocument = {
    generatedAt: new Date().toISOString(),
    sourceUrl,
    entity,
    range: report.range,
    window: report.window,
    coverage: report.coverage,
    summary: {
      postCount: report.postCount,
      measuredCount: report.measuredCount,
      totals: report.totals,
      averages: report.averages,
      engagementRate: report.engagementRate,
      postsPerDay: report.postsPerDay,
      bestHour: report.bestHour,
      bestWeekday: report.bestWeekday,
      busiestHour: report.busiestHour,
      busiestWeekday: report.busiestWeekday,
      uniqueAuthors: report.uniqueAuthors,
      entityCommentCount: report.entityCommentCount,
    },
    highlights: {
      mostDiscussed: report.highlights.mostDiscussed?.id ?? null,
      mostReacted: report.highlights.mostReacted?.id ?? null,
      mostShared: report.highlights.mostShared?.id ?? null,
    },
    commentActivity: report.commentActivity,
    commenters: report.commenters,
    contentTypes: report.contentTypes,
    reactionMix: report.reactionMix,
    hashtags: report.hashtags,
    authors: report.authors,
    timeline: report.timeline,
    audienceHistory: history,
    posts: report.posts,
  };

  downloadFile(exportFileName(entity, 'json'), JSON.stringify(exportDocument, null, 2), 'application/json');
}

function exportFileName(entity, extension) {
  const base = (entity.slug ?? entity.name ?? FALLBACK_NAME)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '') || FALLBACK_NAME;

  const now = new Date();
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
    '-',
    String(now.getHours()).padStart(2, '0'),
    String(now.getMinutes()).padStart(2, '0'),
  ].join('');

  return `fb-analytics-${base}-${stamp}.${extension}`;
}

function downloadFile(fileName, content, mimeType) {
  const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
  const anchor = Object.assign(document.createElement('a'), { href: url, download: fileName });

  document.body.append(anchor);
  anchor.click();
  anchor.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
