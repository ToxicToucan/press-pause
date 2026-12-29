/** The kinds of notes and to-dos. In a file of its own because many files need only this. */



/** Saved values. Labels can change, these can't. */
export const entryKinds = {
  note: 'Note',
  todo: 'To-do',
  /** A note with a category, or one from before notes had them. */
  discovery: 'Note',
} as const;
export type EntryKind = keyof typeof entryKinds;

export const discoveryTypes = {
  obstacle: 'Obstacle',
  lockedDoor: 'Locked door',
  keyItem: 'Key item',
  puzzle: 'Puzzle',
  symbol: 'Symbol',
  path: 'Unexplored path',
  treasure: 'Treasure',
  merchant: 'Merchant',
  character: 'Character',
  boss: 'Boss',
  enemy: 'Enemy',
  document: 'Document',
  mechanic: 'Mechanic',
  mystery: 'Mystery',
  secret: 'Secret',
  code: 'Code',
  item: 'Item',
  power: 'Power',
} as const;
export type DiscoveryType = keyof typeof discoveryTypes;
