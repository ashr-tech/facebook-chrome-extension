export const OTHER_REACTION_KEY = 'other';

export const REACTIONS = Object.freeze([
  { key: 'like', id: '1635855486666999', label: 'Like', emoji: '👍' },
  { key: 'love', id: '1678524932434102', label: 'Love', emoji: '❤️' },
  { key: 'care', id: '613557422527858', label: 'Care', emoji: '🥰' },
  { key: 'haha', id: '115940658764963', label: 'Haha', emoji: '😆' },
  { key: 'wow', id: '478547315650144', label: 'Wow', emoji: '😮' },
  { key: 'sad', id: '908563459236466', label: 'Sad', emoji: '😢' },
  { key: 'angry', id: '444813342392137', label: 'Angry', emoji: '😡' },
  { key: OTHER_REACTION_KEY, id: null, label: 'Other', emoji: '✨' },
]);

const REACTIONS_BY_ID = new Map(REACTIONS.filter((reaction) => reaction.id).map((reaction) => [reaction.id, reaction]));
const REACTIONS_BY_KEY = new Map(REACTIONS.map((reaction) => [reaction.key, reaction]));

export function reactionKeyForId(id) {
  return REACTIONS_BY_ID.get(String(id))?.key ?? OTHER_REACTION_KEY;
}

export function reactionByKey(key) {
  return REACTIONS_BY_KEY.get(key) ?? REACTIONS_BY_KEY.get(OTHER_REACTION_KEY);
}
