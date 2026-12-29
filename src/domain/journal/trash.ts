/** What can be in Deleted. */

export const trashKinds = {
  game: 'Game',
  run: 'Playthrough',
  entry: 'Note or to-do',
  person: 'Character',
  place: 'Place',
  tab: 'Tab',
  session: 'Stopping point',
  photo: 'Photo',
  sketch: 'Drawing',
  map: 'Map',
  connection: 'Connection',
  achievement: 'Achievement',
  event: 'Event',
  review: 'Thoughts',
  script: 'Script',
  part: 'Part of a script',
  link: 'Link',
  collection: 'Collection',
  copy: 'Copy of a game',
  thought: 'Note without a game',
} as const;
export type TrashKind = keyof typeof trashKinds;

/** Something deleted that can still come back. Hidden parts stay hidden here too. */
export type TrashItem = {
  kind: TrashKind;
  id: string;
  title: string;
  /** Null for what belongs to no single game. */
  gameTitle: string | null;
  deletedAt: string;
};
