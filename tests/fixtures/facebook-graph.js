export const PAGE = Object.freeze({
  id: '100000000000001',
  pageId: '200000000000001',
  name: 'Acme Studio',
  url: 'https://web.facebook.com/AcmeStudio',
});

export const GROUP = Object.freeze({
  id: '300000000000001',
  name: 'Acme Builders',
  url: 'https://web.facebook.com/groups/acme.builders/',
});

export const LIKE_ID = '1635855486666999';
export const LOVE_ID = '1678524932434102';

export function storyNode({
  postId,
  creationTime,
  actor,
  to = null,
  text = '',
  url,
  reactions = 0,
  comments = 0,
  shares = 0,
  topReactions = [],
  attachments = [],
  attachedStory = null,
  previewComments = [],
}) {
  const ufiFeedback = {
    id: `feedback:${postId}`,
    subscription_target_id: postId,
    adaptive_ufi_action_renderers: [
      { __typename: 'UFIStoryReactActionRenderer', feedback: { reaction_count: { count: reactions } } },
      { __typename: 'UFIStoryCommentActionRenderer', feedback: { comment_rendering_instance: { comments: { total_count: comments } } } },
      { __typename: 'UFIStoryShareActionRenderer', feedback: { share_count: { count: shares }, i18n_share_count: String(shares) } },
    ],
    top_reactions: {
      edges: topReactions.map(([id, count]) => ({
        visible_in_bling_bar: true,
        node: { id, localized_name: 'localized' },
        i18n_reaction_count: String(count),
        reaction_count: count,
      })),
    },
  };

  return {
    __typename: 'Story',
    id: `story:${postId}`,
    post_id: postId,
    creation_time: creationTime,
    permalink_url: url,
    actors: [{ __typename: 'User', id: actor.id, name: actor.name, url: actor.url }],
    to,
    attachments,
    attached_story: attachedStory,
    comet_sections: {
      content: {
        story: {
          message: text ? { text } : null,
          comet_sections: { message: { story: { message: text ? { text } : null } } },
        },
      },
      feedback: {
        story: {
          story_ufi_container: {
            story: {
              shareable_from_perspective_of_feed_ufi: { __typename: 'Story', post_id: postId },
              feedback_context: {
                feedback_target_with_context: {
                  comet_ufi_summary_and_actions_renderer: { feedback: ufiFeedback },
                  comment_rendering_instance: { comments: { total_count: comments } },
                },
                interesting_top_level_comments: [
                  { comment: { feedback: { reaction_count: { count: 999 }, share_count: { count: 999 } } } },
                  ...previewComments.map((comment) => ({ comment, relevant_contextual_replies: { nodes: [] } })),
                ],
              },
            },
          },
        },
      },
    },
  };
}

export function commentNode({ postId, commentId, createdTime, author, text = '', reactionsText = null, replies = 0, depth = 0 }) {
  const id = btoa(`comment:${postId}_${commentId}`);

  return {
    id,
    legacy_fbid: commentId,
    depth,
    body: text ? { text, ranges: [] } : null,
    author: { __typename: 'User', id: author.id, name: author.name, url: author.url },
    feedback: {
      reactors: reactionsText == null ? null : { count_reduced: reactionsText },
      total_reply_count: replies,
      comment_rendering_instance: null,
    },
    comet_comment_author_name_and_badges_renderer: {
      comment: {
        comet_comment_author_badges: [{ comment: { created_time: createdTime, url: `https://web.facebook.com/posts/${postId}?comment_id=${commentId}`, id } }],
      },
    },
    created_time: createdTime,
  };
}

export function commentPaginationResponse(comments) {
  return {
    data: {
      node: {
        __typename: 'Feedback',
        id: 'feedback-node',
        comment_rendering_instance_for_feed_location: {
          comments: {
            edges: comments.map((node, index) => ({ node: { __typename: 'Comment', ...node }, cursor: `cursor-${index}` })),
          },
        },
      },
    },
  };
}

export function photoAttachment() {
  return [{ media: { __typename: 'Photo', id: 'photo-1' }, styles: { __typename: 'StoryAttachmentPhotoStyleRenderer', attachment: {} } }];
}

export function albumAttachment(count) {
  return [{
    media: { __typename: 'Photo', id: 'photo-1' },
    styles: { __typename: 'StoryAttachmentAlbumStyleRenderer', attachment: { all_subattachments: { count } } },
  }];
}

export function reelAttachment() {
  return [{ media: { __typename: 'GenericAttachmentMedia' }, styles: { __typename: 'StoryAttachmentFBReelsStyleRenderer', attachment: {} } }];
}

export function videoAttachment() {
  return [{ media: { __typename: 'Video' }, styles: { __typename: 'StoryAttachmentUnifiedLightweightVideoStyleRenderer', attachment: {} } }];
}

export function linkAttachment() {
  return [{
    styles: {
      __typename: 'StoryAttachmentGenericLinkRenderer',
      attachment: { web_link: { url: 'https://example.com' } },
    },
  }];
}

export function pageTimelineDocument(stories, { followersText = '1,2 jt pengikut', category = 'Company' } = {}) {
  return {
    require: [[
      'ScheduledServerJS',
      'handle',
      null,
      [{
        __bbox: {
          require: [[
            'RelayPrefetchedStreamCache',
            'next',
            [],
            ['adp_ProfileCometHeaderQuery', {
              __bbox: {
                result: {
                  data: {
                    user: {
                      delegate_page: { id: PAGE.pageId, category_name: category, name: PAGE.name },
                      profile_header_renderer: {
                        user: {
                          id: PAGE.id,
                          name: PAGE.name,
                          url: PAGE.url,
                          delegate_page: { id: PAGE.pageId, is_business_page_active: false },
                          profile_social_context: {
                            content: [{ text: { text: followersText }, uri: `${PAGE.url}/followers/` }],
                          },
                        },
                      },
                      timeline_list_feed_units: { edges: stories.map((node) => ({ node })) },
                    },
                  },
                },
              },
            }],
          ]],
        },
      }],
    ]],
  };
}

export function groupHeaderDocument({ membersText = '19,1 rb anggota', facepileCount = 19090, privacyText = 'Grup Privat' } = {}) {
  return {
    data: {
      group: {
        profile_header_renderer: {
          group: {
            __typename: 'Group',
            id: GROUP.id,
            name: GROUP.name,
            url: GROUP.url,
            privacy_info: { title: { text: privacyText } },
            group_member_profiles: { formatted_count_text: membersText },
            if_viewer_can_see_members_facepile_in_entity_header: { facepile_profiles: { count: facepileCount } },
          },
        },
      },
    },
  };
}

export function groupFeedResponse(stories) {
  const [first, ...rest] = stories;

  const lines = [
    { data: { node: { __typename: 'Group', id: GROUP.id, group_feed: { edges: [{ node: first }] } } }, extensions: {} },
    ...rest.map((node, index) => ({
      label: 'GroupsCometFeedRegularStories_paginationGroup$stream$GroupsCometFeedRegularStories_group_group_feed',
      path: ['node', 'group_feed', 'edges', index + 1],
      data: { node },
      extensions: {},
    })),
    {
      label: 'GroupsCometFeedRegularStories_paginationGroup$defer$GroupsCometFeedRegularStories_group_group_feed$page_info',
      path: ['node', 'group_feed'],
      data: { page_info: { has_next_page: true, end_cursor: 'cursor' } },
    },
  ];

  return lines.map((line) => JSON.stringify(line)).join('\n');
}

export function standaloneFeedbackChunk(postId, { reactions, comments, shares }) {
  return {
    label: 'CometFeedStory$defer$feedback',
    data: {
      comet_ufi_summary_and_actions_renderer: {
        feedback: {
          subscription_target_id: postId,
          adaptive_ufi_action_renderers: [
            { feedback: { reaction_count: { count: reactions } } },
            { feedback: { comment_rendering_instance: { comments: { total_count: comments } } } },
            { feedback: { share_count: { count: shares } } },
          ],
        },
      },
    },
  };
}
