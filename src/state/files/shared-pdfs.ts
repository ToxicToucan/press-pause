/** PDFs that another app sent here, until the player says which game they are for. */

import { Directory, File, Paths } from 'expo-file-system';

import type { SharedIn } from '@/domain/files/shared-in';
import { titleOfFile } from '@/domain/files/pdf';

import { toAddress } from './opened-files';

/** iOS puts a copy here of a file that is opened with the app. */
const inbox = () => new Directory(Paths.document, 'Inbox');
const folder = () => new Directory(Paths.document, 'shared-pdfs');
/** On the end of the name once the player is done with one. It stays until the app starts again, so Undo works. */
const done = '.done';
let isTidy = false;
/** Files of which iOS gave the address and no copy. */
const given = new Set<string>();

/** Takes the address of a PDF. False for anything else. */
export function takePdf(address: string): boolean {
  if (!/^file:\/\/\/[^?#]+\.pdf$/i.test(address)) return false;
  if (!/\/Documents\/Inbox\/[^/]+$/.test(address)) given.add(address);
  return true;
}

type SharedPdf = Extract<SharedIn, { kind: 'pdf' }>;

/** Everything that waits for a game. */
export async function readPdfs(): Promise<SharedPdf[]> {
  const place = folder();
  const isTaken = (name: string) => new File(place, name).exists || new File(place, `${name}${done}`).exists;
  /**
   * Beside one with the same name that still waits, or that the player is done with. Under the name of that
   * one it would count as done as well, and never show.
   */
  const spotFor = (name: string) => {
    let free = name;
    for (let turn = 2; isTaken(free); turn++) free = name.replace(/(\.pdf)$/i, ` ${turn}$1`);
    return new File(place, free);
  };
  const isPdf = (item: File | Directory): item is File => item instanceof File && /\.pdf$/i.test(item.name);
  const came = inbox().exists ? inbox().list().filter(isPdf) : [];
  if (came.length + given.size > 0) place.create({ intermediates: true, idempotent: true });
  for (const file of came) await file.move(spotFor(file.name));
  for (const address of [...given]) {
    given.delete(address);
    const file = new File(toAddress(address));
    await file.copy(spotFor(file.name));
  }
  if (!place.exists) return [];
  if (!isTidy) {
    for (const item of place.list()) if (item.name.endsWith(done)) item.delete();
    isTidy = true;
  }
  return place
    .list()
    .filter(isPdf)
    .map((file) => ({
      id: `pdf-${file.name}`,
      at: file.modificationTime ?? 0,
      kind: 'pdf',
      file: file.uri,
      name: titleOfFile(file.name),
    }));
}

/**
 * Marks a shared PDF as filed by giving its file another ending, so nothing about it has to be kept
 * elsewhere.
 */
export function setPdfDone(id: string, isDone: boolean): void {
  if (!id.startsWith('pdf-')) return;
  const name = id.slice('pdf-'.length);
  const file = new File(folder(), isDone ? name : `${name}${done}`);
  if (file.exists) file.rename(isDone ? `${name}${done}` : name);
}
