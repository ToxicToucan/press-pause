/** The player can fix this. The message is safe to show as written. */
export class ValidationError extends Error {
  override name = 'ValidationError';
}

/** What is being saved was deleted meanwhile, such as on another device. Trying again never helps, so the
 *  message says where the thing may be. */
export class GoneError extends ValidationError {
  override name = 'GoneError';
  constructor(what: string) {
    super(
      `This ${what} was deleted, so this can't be saved. Copy what you typed, then look in Deleted, under Options.`,
    );
  }
}

/** The journal was written by a newer version of the app, so we leave it alone. */
export class NewerJournalError extends Error {
  override name = 'NewerJournalError';
}
