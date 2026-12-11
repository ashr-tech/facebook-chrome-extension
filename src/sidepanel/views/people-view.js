import { EntityKind } from '../../shared/constants.js';
import { barList } from '../charts/bar-list.js';
import { chartCard } from '../charts/chart-card.js';
import { dataTable } from '../charts/data-table.js';
import { formatAverage, formatCount, formatDate, formatPercent, pluralize } from '../utils/format.js';
import { emptyState, externalLink, notice, sectionHeading, statGrid, statTile } from './components.js';

const PEOPLE_SHOWN = 10;
const CONCENTRATION_GROUP_SIZE = 3;
const UNKNOWN_MEMBER = 'Unknown member';
const UNKNOWN_PERSON = 'Unknown person';

const NO_COMMENTERS_NOTE = 'No comments loaded yet. Facebook sends a few comments with each post, and opening a post’s comments loads more.';

export function peopleView({ report, entity }) {
  if (report.postCount === 0) {
    return [emptyState({ title: 'No people yet', body: 'Load some posts to see who posts and comments here.' })];
  }

  const isGroup = entity.kind === EntityKind.GROUP;

  return [
    isGroup ? postersSection(report) : null,
    commentersSection(report, entity),
  ];
}

function postersSection(report) {
  const byPosts = report.authors.slice(0, PEOPLE_SHOWN);
  const byEngagement = [...report.authors].sort((left, right) => right.engagement - left.engagement).slice(0, PEOPLE_SHOWN);

  return [
    sectionHeading('Who posts'),
    statGrid(
      statTile({ value: formatCount(report.uniqueAuthors), label: 'Members posting' }),
      statTile({ value: formatAverage(report.postCount / Math.max(1, report.uniqueAuthors)), label: 'Posts per member' }),
      report.authors.length > CONCENTRATION_GROUP_SIZE
        ? statTile({ value: formatPercent(topPostersShare(report)), label: `Posts by the top ${CONCENTRATION_GROUP_SIZE} members` })
        : null,
    ),
    postersCard({
      id: 'members-by-posts',
      title: 'Most active members',
      subtitle: 'Members with the most posts',
      members: byPosts,
      valueOf: (member) => member.posts,
      tooltipValue: (member) => pluralize(member.posts, 'post'),
    }),
    postersCard({
      id: 'members-by-engagement',
      title: 'Most engaging members',
      subtitle: 'Members whose posts earned the most engagement',
      members: byEngagement,
      valueOf: (member) => member.engagement,
      tooltipValue: (member) => `${formatCount(member.engagement)} engagement`,
    }),
  ];
}

function commentersSection(report, entity) {
  const { commenters, commentActivity } = report;

  if (commenters.length === 0) {
    return [sectionHeading('Who comments'), notice(NO_COMMENTERS_NOTE)];
  }

  return [
    sectionHeading('Who comments'),
    statGrid(
      statTile({ value: formatCount(commentActivity.people), label: 'People commenting' }),
      statTile({ value: formatCount(commentActivity.total), label: 'Comments loaded' }),
      statTile({ value: formatAverage(commentActivity.total / commentActivity.people), label: 'Comments per person' }),
      entity.kind === EntityKind.GROUP ? null : statTile({ value: formatCount(report.entityCommentCount), label: 'Replies by this page' }),
    ),
    commentersCard(commenters.slice(0, PEOPLE_SHOWN)),
  ];
}

function postersCard({ id, title, subtitle, members, valueOf, tooltipValue }) {
  return chartCard({
    id,
    title,
    subtitle,
    renderChart: () => barList({
      ariaLabel: title,
      items: members.map((member) => ({
        label: member.name || UNKNOWN_MEMBER,
        value: valueOf(member),
        valueText: formatCount(valueOf(member)),
        tooltip: {
          value: tooltipValue(member),
          label: member.name || UNKNOWN_MEMBER,
          details: [pluralize(member.posts, 'post'), `${formatAverage(member.averageEngagement)} avg. engagement`],
        },
      })),
    }),
    renderTable: () => dataTable({
      caption: title,
      columns: [{ label: 'Member' }, { label: 'Posts', numeric: true }, { label: 'Engagement', numeric: true }, { label: 'Avg.', numeric: true }],
      rows: members.map((member) => [
        externalLink(member.url, member.name || UNKNOWN_MEMBER),
        formatCount(member.posts),
        formatCount(member.engagement),
        formatAverage(member.averageEngagement),
      ]),
    }),
  });
}

function commentersCard(commenters) {
  const title = 'Top commenters';

  return chartCard({
    id: 'top-commenters',
    title,
    subtitle: 'People with the most loaded comments',
    renderChart: () => barList({
      ariaLabel: title,
      items: commenters.map((person) => ({
        label: person.name || UNKNOWN_PERSON,
        value: person.comments,
        valueText: formatCount(person.comments),
        tooltip: {
          value: pluralize(person.comments, 'comment'),
          label: person.name || UNKNOWN_PERSON,
          details: [
            `On ${pluralize(person.posts, 'post')}`,
            `${pluralize(person.reactions, 'reaction')} on their comments`,
            `Last commented ${formatDate(person.lastCommentAt)}`,
          ],
        },
      })),
    }),
    renderTable: () => dataTable({
      caption: title,
      columns: [{ label: 'Person' }, { label: 'Comments', numeric: true }, { label: 'Posts', numeric: true }, { label: 'Reactions', numeric: true }],
      rows: commenters.map((person) => [
        externalLink(person.url, person.name || UNKNOWN_PERSON),
        formatCount(person.comments),
        formatCount(person.posts),
        formatCount(person.reactions),
      ]),
    }),
  });
}

function topPostersShare(report) {
  const topPosts = report.authors.slice(0, CONCENTRATION_GROUP_SIZE).reduce((sum, member) => sum + member.posts, 0);

  return report.postCount > 0 ? (topPosts / report.postCount) * 100 : null;
}
