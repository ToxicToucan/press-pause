/** The player can fix this. The message is safe to show as written. */
export class ValidationError extends Error {
  override name = 'ValidationError';
}

/** The journal was written by a newer version of the app, so we leave it alone. */
export class NewerJournalError extends Error {
  override name = 'NewerJournalError';
}
