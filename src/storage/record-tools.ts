/** What every file here needs to save a record. The tests put in a clock and IDs of their own. */
export type RecordTools = {
  now: () => Date;
  newId: () => string;
  /** A SHA-256 of the text, for telling a damaged backup from a whole one. */
  digest: (text: string) => Promise<string>;
};
