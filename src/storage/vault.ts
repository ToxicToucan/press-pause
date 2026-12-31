/**
 * "Keep notes in Obsidian": first takes in what changed in the folder, then writes what changed in
 * the app.
 */

import { gameNotes, toPageRef, type PageRef } from '@/domain/writing/notepad';
import {
  aliasesOf,
  flat,
  folderOfPath,
  followLink,
  idProperty,
  isNamedBy,
  markOf,
  mergeProperties,
  propertyOf,
  readFile,
  readLinks,
  tidy,
  titleOfPath,
  withoutProperty,
  withTitle,
  wordsOf,
  writeFile,
  type FileParts,
} from '@/domain/files/vault-page';
import { toFileName } from '@/domain/files/obsidian';

import {
  copyName,
  isCopy,
  recordFile,
  syncFolder,
  toWritten,
  type Disk,
  type SyncTools,
} from './folder-sync';
import type { Journal } from './journal';
import type { KeptFile, RawPage } from './vault-files';
import { knownProperties, obsidianExport, unsorted, type KeptPage } from './obsidian';
import type { WrittenPage } from './notepad-pages';

export type VaultFile = {
  /** Inside the folder, with forward slashes. */
  path: string;
  size: number;
  /** When it was last changed, in any unit. */
  modified: number;
};

export interface VaultDisk extends Disk {
  /** `waiting` are files that a cloud drive has and this phone doesn't yet. They are on their way. */
  list(): Promise<{ files: VaultFile[]; waiting: string[] }>;
}

export type VaultTools = SyncTools & {
  /** Is open in a form, which would save its older words over the new ones. */
  isOpen?: (page: PageRef) => boolean;
  /** The player asked to have the folder written again after all of it was gone. */
  startsOver?: boolean;
};

export type VaultNews = {
  /** Pages of the app that got new words or another name from Obsidian. */
  received: number;
  /** Which ones, such as `entry/<id>`. */
  arrived: string[];
  /** Notes that were made there. */
  welcomed: number;
  /** Changed on both sides, or in a part that the app writes. Both are kept. */
  doubled: number;
  written: number;
  /** Pages with changes that wait until the player is done with them in the app. */
  held: string[];
  /** Names of files that the app can't hold. They stay as they are. */
  refused: string[];
  /** Files that iCloud hasn't sent yet. */
  waiting: number;
  /** Every file from last time is gone, so nothing was done. The folder may only be somewhere else. */
  isGone: boolean;
};

const hiddenMark = 'hidden';
/** Kinds whose file has the name of the page. */
const isRenamed = ({ kind }: WrittenPage) => kind !== 'notes';

const isMarkdown = (path: string) => /\.md$/i.test(path);
const lower = (path: string) => path.toLowerCase();
const withoutEnd = (path: string) => path.replace(/\.md$/i, '');
const markName = (name: string) => markOf(name);
const markBlock = (block: string) => markOf(flat(block));

/**
 * What the app put in a file, and after a space the marks of the other names in it, so they are still known
 * as the app's own once they are gone there.
 */
const markMade = (page: KeptPage) => {
  const made = markOf(JSON.stringify([page.properties, page.words?.file, page.words?.raw, page.block]));
  return [made, ...aliasesOf(page.properties).map((name) => markOf(name))].join(' ');
};
/** The same without its first part, for a file that has to be looked at again. */
const looksAgain = (row: KeptFile | null) => row?.madeMark?.replace(/^\S+/, '') || null;

const writtenRef = (page: string): WrittenPage | null => {
  const ref = toPageRef(page);
  return ref && ref.kind !== 'map' ? (ref as WrittenPage) : null;
};

/** Where every page is right now. */
type Found = {
  page: string;
  file: VaultFile;
  /** How it was last time. Null when this journal doesn't know, as after an older backup. */
  row: KeptFile | null;
};

/**
 * Brings the app and a folder in Obsidian to the same words. What was written there comes in first, and only
 * then the app writes. Each side is compared with how both were last time. So a change on one side goes to
 * the other, and with changes on both sides both versions stay. A file that is missing never deletes anything.
 */
export async function keepInVault(
  journal: Journal,
  disk: VaultDisk,
  tools: VaultTools,
  folder: string,
): Promise<VaultNews> {
  const news: VaultNews = {
    received: 0,
    arrived: [],
    welcomed: 0,
    doubled: 0,
    written: 0,
    held: [],
    refused: [],
    waiting: 0,
    isGone: false,
  };
  // What came in as a new page gets its file in the next round, and so do games the folder didn't know.
  for (let round = 0; round < 3; round++) {
    if (!(await syncOnce(journal, disk, tools, folder, news))) break;
  }
  return news;
}

/** Returns whether there is more to do. */
async function syncOnce(
  journal: Journal,
  disk: VaultDisk,
  tools: VaultTools,
  folder: string,
  news: VaultNews,
): Promise<boolean> {
  const { files, waiting } = await disk.list();
  news.waiting = waiting.length;
  news.refused = [];
  news.held = [];
  const rows = await journal.keptFiles.list();
  if (files.length === 0 && rows.length > 0 && !tools.startsOver) {
    news.isGone = true;
    return false;
  }
  // With nothing to compare it to, a file on its way would be there twice.
  if (rows.length === 0 && waiting.length > 0) return false;
  /** What an export from before the switch wrote, which is ours to replace. */
  const exported = toWritten(await disk.read(recordFile));
  const isOurs = async (path: string, text: string) =>
    exported.get(path)?.includes(await tools.digest(text)) ?? false;
  const sizes = new Map(files.map(({ path, size }) => [lower(path), size]));
  const waits = new Set(waiting.map(lower));
  const texts = new Map<string, string>();
  const read = async (path: string): Promise<string> => {
    const known = texts.get(path);
    if (known !== undefined) return known;
    const text = (await disk.read(path)) ?? '';
    texts.set(path, text);
    return text;
  };
  /** Not a text at all. Writing it back would break it for good. */
  const isBroken = (text: string) => text.includes('\uFFFD');

  // 1. Find each page, also when its file was moved or got another name.
  const notes = files.filter(({ path }) => isMarkdown(path));
  const byPath = new Map(notes.map((file) => [lower(file.path), file]));
  const found = new Map<string, Found>();
  const claimed = new Set<string>();
  const claim = (page: string, file: VaultFile, row: KeptFile | null) => {
    found.set(page, { page, file, row });
    claimed.add(lower(file.path));
  };
  const idIn = (text: string) => propertyOf(readFile(text).properties, idProperty);
  const rowOf = new Map(rows.map((row) => [row.page, row]));
  for (const row of rows) {
    const file = byPath.get(lower(row.path));
    if (!file) continue;
    if (file.size === row.size && file.modified === row.modified) claim(row.page, file, row);
    else {
      const id = idIn(await read(file.path));
      // Without the property it is still the file from last time.
      if (id === null || id === row.page) claim(row.page, file, row);
    }
  }
  const strangers: { file: VaultFile; text: string }[] = [];
  for (const file of notes) {
    if (claimed.has(lower(file.path))) continue;
    const text = await read(file.path);
    const id = idIn(text);
    // A second file with the same page in it is a copy the player made.
    if (id && !found.has(id) && !isCopy(file.path) && (rowOf.has(id) || (await isThere(journal, id)))) {
      claim(id, file, rowOf.get(id) ?? null);
    } else strangers.push({ file, text });
  }

  const gameAt = new Map<string, string>();
  for (const { page, file } of found.values()) {
    // A new note can't go to a game that was deleted. It waits in its file, in case the game comes back.
    if (page.startsWith('game/') && (await isThere(journal, page))) {
      gameAt.set(lower(folderOfPath(file.path)), page.slice('game/'.length));
    }
  }
  const gameOf = (path: string): string | null => {
    for (let at = folderOfPath(path); at; at = folderOfPath(at.slice(0, -1))) {
      const game = gameAt.get(lower(at));
      if (game) return game;
    }
    return null;
  };

  /** What the app has for each page that has words of the player. */
  const raws = new Map<string, RawPage | null>();
  for (const page of found.keys()) {
    const ref = writtenRef(page);
    if (ref) raws.set(page, await journal.keptFiles.find(ref));
  }
  /** What a page is called, with the name its file has now. */
  const nameNow = ({ page, file, row }: Found): string | null => {
    const ref = writtenRef(page);
    const raw = raws.get(page);
    if (!ref || !raw || ref.kind === 'notes' || ref.kind === 'script') return null;
    const title = titleOfPath(file.path);
    return row && title !== titleOfPath(row.path) ? title : raw.name;
  };
  const nameByPath = new Map<string, string | null>();
  /** Each game's names by file, for links with only a name in them. */
  const nameByTitle = new Map<string, string>();
  for (const one of found.values()) {
    const name = nameNow(one);
    nameByPath.set(lower(withoutEnd(one.file.path)), name);
    const game = gameOf(one.file.path);
    if (name && game) nameByTitle.set(`${game}/${lower(titleOfPath(one.file.path))}`, name);
  }
  /** The player's words in a file, the way the app writes them. */
  const wordsIn = (parts: FileParts, path: string) =>
    readLinks(wordsOf(parts), (target) => {
      const to = followLink(path, target);
      if (to === null) return null;
      const inVault = to.startsWith(`${folder}/`) ? to.slice(folder.length + 1) : to;
      return (
        nameByPath.get(lower(to)) ??
        nameByPath.get(lower(inVault)) ??
        nameByTitle.get(`${gameOf(path)}/${lower(titleOfPath(to))}`) ??
        null
      );
    });
  /** All of a note, with the first line that is the name of its file. */
  const textOf = (ref: WrittenPage, words: string, title: string, earlier: string, wasNamed: boolean) =>
    (ref.kind === 'entry' || ref.kind === 'thought') && wasNamed ? withTitle(title, words, earlier) : words;

  /** Files that nobody may write this time. */
  const untouched = new Set<string>(waits);
  let hasMore = false;
  const keepCopy = async (path: string, text: string) => {
    const parts = readFile(text);
    const copy = await copyName(path, disk);
    await disk.write(
      copy,
      writeFile({ ...parts, properties: withoutProperty(parts.properties, idProperty) }),
    );
    news.doubled++;
  };
  /** Pages whose words from Obsidian have a place of their own by now. */
  const keptBoth = new Set<string>();
  /** Keeps the words from Obsidian as a note of their own, or as a file where the app can't. */
  const keepBoth = async (one: Found, raw: RawPage, words: string) => {
    const name = `${raw.name || gameNotes} (from Obsidian)`;
    const page = await journal.keptFiles.welcome(
      { kind: raw.gameId ? 'entry' : 'thought', gameId: raw.gameId, name, text: `${name}\n\n${words}` },
      () => null,
    );
    if (page) news.doubled++;
    else await keepCopy(one.file.path, await read(one.file.path));
    keptBoth.add(one.page);
    hasMore = true;
  };

  // 2. Take in what was written there.
  const saved: KeptFile[] = [];
  const gone: string[] = [];
  const lost = new Set<string>();
  /** Files of pages that were deleted in the app, with what is known about them. */
  const leftBy = new Map<string, KeptFile>();
  for (const one of found.values()) {
    const { page, file, row } = one;
    const ref = writtenRef(page);
    if (!ref) continue;
    const raw = raws.get(page) ?? null;
    const isSame = row && row.path === file.path && row.size === file.size && row.modified === file.modified;
    if (isSame) continue;
    const text = await read(file.path);
    if (isBroken(text)) {
      untouched.add(lower(file.path));
      news.refused.push(titleOfPath(file.path));
      continue;
    }
    // A file with nothing in it at all is a file that went wrong, not a page the player emptied.
    if (!text.trim()) {
      lost.add(page);
      continue;
    }
    const parts = readFile(text);
    const wordsMark = markOf(wordsOf(parts));
    const hasNewWords = wordsMark !== row?.wordsMark;
    const title = titleOfPath(file.path);
    const hasNewName = Boolean(row) && isRenamed(ref) && title !== titleOfPath(row!.path);
    if (!raw) {
      // Deleted in the app, but written in since. The newer words win a place of their own.
      // With its game deleted as well, everything waits as it is.
      if (hasNewWords && row && (gameOf(file.path) || ref.kind === 'thought')) {
        strangers.push({ file, text });
        found.delete(page);
        leftBy.set(lower(file.path), row);
        rowOf.delete(page);
        gone.push(page);
      }
      continue;
    }
    if (!hasNewWords && !hasNewName) continue;
    const isNote = ref.kind === 'entry' || ref.kind === 'thought';
    const oldTitle = row ? titleOfPath(row.path) : title;
    const wasNamed = isNote && isNamedBy(raw.text, oldTitle);
    const words = wordsIn(parts, file.path);
    const next = textOf(ref, words, title, raw.text, wasNamed);
    if (row?.textMark === hiddenMark) {
      if (hasNewWords && words) await keepBoth(one, raw, words);
      continue;
    }
    const isNew = tidy(next) !== tidy(raw.text);
    const isChangedHere = row?.textMark !== markOf(raw.text);
    const name =
      hasNewName && !isNote && row!.nameMark === markName(raw.name) && title !== raw.name ? title : undefined;
    // A note can't be empty, so its words from before come back.
    const isEmptied = isNote && !next.trim();
    if (isNew && isChangedHere && !isEmptied && hasNewWords) {
      await keepBoth(one, raw, words);
      if (name === undefined) continue;
    }
    const takesText = isNew && !isChangedHere && !isEmptied;
    if (!takesText && name === undefined) continue;
    const file_: KeptFile = {
      page,
      path: file.path,
      textMark: takesText ? markOf(tidy(next)) : markOf(raw.text),
      wordsMark: takesText ? wordsMark : (row?.wordsMark ?? wordsMark),
      blockMark: row?.blockMark ?? markBlock(parts.block),
      nameMark: markName(name ?? raw.name),
      madeMark: looksAgain(row),
      size: null,
      modified: null,
    };
    try {
      const isBusy = tools.isOpen?.(ref);
      const isTaken =
        !isBusy &&
        (await journal.keptFiles.receive(
          { ref, before: raw, text: takesText ? next : undefined, name },
          file_,
        ));
      if (isTaken) {
        news.received++;
        news.arrived.push(page);
        rowOf.set(page, file_);
        one.row = file_;
      } else {
        news.held.push(title);
        untouched.add(lower(file.path));
      }
    } catch {
      // Longer than a note can be, for example.
      news.refused.push(title);
      untouched.add(lower(file.path));
    }
  }

  // 3. New files become pages of the app.
  const adopted = new Set<string>();
  for (const { file, text } of strangers) {
    const { path } = file;
    if (isCopy(path) || isBroken(text) || (await isOurs(path, text))) continue;
    // From before the switch, and changed since. It takes part once the pages of today are there.
    if (exported.has(path) && idIn(text) === null) {
      hasMore = true;
      continue;
    }
    const parts = readFile(text);
    const gameId = gameOf(path);
    const isLoose = !path.includes('/') || path.startsWith(`${unsorted}/`);
    if (!gameId && !isLoose) continue;
    const oldId = idIn(text);
    // A list of something that is gone.
    if (oldId && !writtenRef(oldId)) continue;
    const title = titleOfPath(path);
    const words = wordsIn(parts, path);
    const isUnnamed = /^Untitled(?: \d+)?$/i.test(title);
    if (isUnnamed && !words) continue;
    const inside = gameId ? path.slice(folderOfFolder(path, gameAt).length).split('/')[0] : '';
    const kind = !gameId
      ? 'thought'
      : inside === 'Characters'
        ? 'person'
        : inside === 'Places'
          ? 'place'
          : 'entry';
    const isNote = kind === 'entry' || kind === 'thought';
    const saysItsName = isUnnamed || toFileName(words.split('\n')[0].replace(/^#+\s+/, '')) === title;
    const whole = isNote && !saysItsName ? withTitle(title, words) : words;
    let row: KeptFile | null = null;
    const page = await journal.keptFiles.welcome(
      { kind, gameId, name: title, text: whole },
      (made) =>
        (row = {
          page: made,
          path,
          textMark: markOf(tidy(whole)),
          wordsMark: markOf(wordsOf(parts)),
          blockMark: markBlock(parts.block),
          nameMark: '',
          madeMark: looksAgain(leftBy.get(lower(path)) ?? (oldId ? rowOf.get(oldId) : null) ?? null),
          size: null,
          modified: null,
        }),
    );
    if (page) {
      news.welcomed++;
      adopted.add(lower(path));
      claim(page, file, row);
      raws.set(page, await journal.keptFiles.find(toPageRef(page)!));
    } else {
      news.refused.push(title);
      untouched.add(lower(path));
    }
    hasMore = true;
  }

  // 4. Write what the app has.
  const known = (page: string) => found.get(page)?.file.path ?? (rowOf.get(page)?.path || null);
  const taken = new Set<string>([...gameAt.keys()].map((path) => path.slice(0, -1)));
  for (const [page] of rowOf) {
    const path = known(page);
    if (path) taken.add(withoutEnd(path));
  }
  for (const { file } of found.values()) taken.add(withoutEnd(file.path));
  for (const path of waiting) taken.add(withoutEnd(path));
  for (const { file } of strangers) if (!exported.has(file.path)) taken.add(withoutEnd(file.path));
  const all = await obsidianExport(journal, folder, {
    last: (page) => (known(page) ? withoutEnd(known(page)!) : null),
    find: (page, name) => {
      const path = known(page);
      if (!path) return null;
      const mark = found.get(page)?.row?.nameMark ?? rowOf.get(page)?.nameMark;
      const title = titleOfPath(path);
      const fits = title === toFileName(name) || title.replace(/ \d+$/, '') === toFileName(name);
      return fits || !mark || mark === markName(name) ? withoutEnd(path) : null;
    },
    taken,
  });

  const isExported = new Set<string>();
  try {
    for (const { path, page } of all.notes) {
      if (!page) continue;
      isExported.add(page.id);
      const one = found.get(page.id);
      const from = one?.file ?? byPath.get(lower(path));
      // It may be on its way under another name, and would be there twice.
      if (!from && waiting.length > 0) continue;
      if (untouched.has(lower(path)) || (from && untouched.has(lower(from.path)))) continue;
      const madeMark = markMade(page);
      const last = one?.row;
      const isStill =
        last &&
        last.madeMark === madeMark &&
        last.path === from!.path &&
        last.size === from!.size &&
        last.modified === from!.modified &&
        lower(path) === lower(from!.path);
      if (isStill) continue;
      const before = from && !lost.has(page.id) ? await read(from.path) : null;
      const row = last ?? null;
      const isWhole = Boolean(before?.trim());
      const parts = isWhole ? readFile(before!) : null;
      if (from && parts && !one) {
        // An export from before the switch. What the player changed in it stays next to the page.
        if (!(await isOurs(from.path, before!))) await keepCopy(from.path, before!);
      }
      const old = one ? parts : null;
      const isTouched =
        old?.block && row && markBlock(old.block) !== row.blockMark && flat(old.block) !== flat(page.block);
      if (isTouched) await keepCopy(from!.path, before!);
      const next = compose(page, { path, from: from?.path ?? path, row }, old, (some) =>
        wordsIn(some, from!.path),
      );
      const isMoved = Boolean(from) && lower(from!.path) !== lower(path);
      // A phone takes two names that differ only in capitals for one file, so that one stays as it is.
      const to = from && !isMoved ? from.path : path;
      if (next !== before || isMoved) {
        // Obsidian may have saved it since it was read.
        if (from && ((await disk.read(from.path)) ?? '') !== (before ?? (await read(from.path)))) {
          hasMore = true;
          continue;
        }
        await disk.write(to, next);
        if (isMoved) await disk.remove(from!.path);
        news.written++;
      }
      const isFresh = next !== before || isMoved || !from;
      saved.push({
        page: page.id,
        path: to,
        textMark: page.words && (page.words.raw === null ? hiddenMark : markOf(page.words.raw)),
        wordsMark: markOf(wordsOf(readFile(next))),
        blockMark: markBlock(page.block),
        nameMark: markName(page.name),
        madeMark,
        size: isFresh ? null : from!.size,
        modified: isFresh ? null : from!.modified,
      });
    }

    // 5. Take away what the app no longer shows, unless there is something of the player's in it.
    for (const page of new Set([...rowOf.keys(), ...found.keys()])) {
      if (isExported.has(page)) continue;
      const one = found.get(page);
      if (!one) {
        if (!waits.has(lower(rowOf.get(page)!.path))) gone.push(page);
        continue;
      }
      const { file, row } = one;
      if (untouched.has(lower(file.path)) || adopted.has(lower(file.path))) continue;
      const parts = readFile(await read(file.path));
      const isBlockOurs = row !== null && markBlock(parts.block) === row.blockMark;
      const words = wordsOf(parts);
      const game = gameOf(file.path);
      let canGo = isBlockOurs && (writtenRef(page) ? markOf(words) === row.wordsMark : !words);
      if (!canGo && keptBoth.has(page)) {
        // Such as a note of another playthrough. Its file would be taken for new words every time.
        if (parts.block && !isBlockOurs) await keepCopy(file.path, await read(file.path));
        canGo = true;
      }
      if (!canGo && isBlockOurs && !writtenRef(page) && game && page !== 'home/all') {
        // A list that is hidden now can't stay for what the player wrote on it. Those words become a note.
        const text = `Written in Obsidian\n\n${wordsIn(parts, file.path)}`;
        const note = { kind: 'entry', gameId: game, name: '', text } as const;
        canGo = (await journal.keptFiles.welcome(note, () => null)) !== null;
        if (canGo) news.welcomed++;
        hasMore = true;
      }
      if (!canGo) continue;
      if ((await disk.read(file.path)) !== (await read(file.path))) continue;
      await disk.remove(file.path);
      gone.push(page);
    }
  } finally {
    await journal.keptFiles.save(saved, gone);
  }

  // 6. Pictures never change, so the export's own way of bringing them is enough.
  const quick: Disk = { ...disk, size: async (path) => sizes.get(lower(path)) ?? null };
  const pictures = await syncFolder(
    { ...all, notes: [], pictures: all.pictures.filter(({ path }) => !waits.has(lower(path))) },
    quick,
    tools,
  );
  news.written += pictures.written;
  return hasMore;
}

/** Whether a page is one the app knows. Lists are found by the game they are about. */
async function isThere(journal: Journal, page: string): Promise<boolean> {
  const ref = writtenRef(page);
  if (ref) return (await journal.keptFiles.find(ref)) !== null;
  if (page === 'home/all') return true;
  const [kind, id] = page.split('/');
  if (kind === 'map') return (await journal.maps.reveal(id)) !== null;
  if (kind === 'scripts') return journal.keptFiles.hasScript(id);
  return ['game', 'journal'].includes(kind) && (await journal.games.find(id)) !== null;
}

/** The folder of the game a file is in, with its slash. */
function folderOfFolder(path: string, games: Map<string, string>): string {
  let at = folderOfPath(path);
  while (at && !games.has(lower(at))) at = folderOfPath(at.slice(0, -1));
  return at;
}

/**
 * The whole file. Words that say the same already stay exactly as they were written there, and so does what
 * the player wrote on a page whose words don't come back.
 */
function compose(
  page: KeptPage,
  { path, from, row }: { path: string; from: string; row: KeptFile | null },
  old: FileParts | null,
  wordsIn: (parts: FileParts) => string,
): string {
  const ours = new Set(row?.madeMark?.split(' ').slice(1));
  const properties = old
    ? mergeProperties(page.properties, old.properties, knownProperties, (name) => ours.has(markOf(name)))
    : page.properties;
  const fresh = { properties, before: tidy(page.words?.file ?? ''), block: page.block, after: '' };
  if (!old) return writeFile(fresh);
  if (page.words) {
    const { raw } = page.words;
    const words = wordsIn(old);
    const isNote = /^(?:entry|thought)\//.test(page.id);
    const isNamed = (at: string) => isNote && isNamedBy(raw ?? '', titleOfPath(at));
    const said = isNamed(from) ? withTitle(titleOfPath(from), words, raw ?? '') : words;
    if (tidy(said) !== tidy(raw ?? '') || isNamed(from) !== isNamed(path)) return writeFile(fresh);
  }
  return writeFile({ properties, before: old.before, block: page.block, after: old.after });
}
