/**
 * The names of the backups the app puts in a folder by itself, and which of them can go. Alter Vox does it
 * the same way, so what is learned in one is worth a look in the other.
 */

/** The newest ones stay. */
export const folderCopiesKept = 3;

const two = (part: number) => String(part).padStart(2, '0');

/** Such as "Press Pause auto 2027-01-02 1305.json", in the time of the phone. */
export const nameOfFolderCopy = (app: string, at: Date, ending: string) =>
  `${app} auto ${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())} ${two(at.getHours())}${two(at.getMinutes())}.${ending}`;

/** Only names the app gives by itself. A backup someone made by hand never fits, so it always stays. */
const isOurs = (app: string, name: string) =>
  name.startsWith(`${app} auto `) &&
  /^\d{4}-\d{2}-\d{2} \d{4}\.(json|journalbackup)$/.test(name.slice(app.length + 6));

/** Those that can go now that `newest` is there. */
export function folderCopiesToDrop(app: string, names: readonly string[], newest: string): string[] {
  const older = names.filter((name) => isOurs(app, name) && name !== newest);
  // The day and the time come right after the same words, so the alphabet has them in order.
  return older.sort().slice(0, Math.max(0, older.length - (folderCopiesKept - 1)));
}
