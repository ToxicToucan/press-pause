/**
 * Writes the journal as a folder of Markdown notes. The ZIP and the folder that is kept up to date
 * both come from here.
 */

import { inOrder } from '@/domain/basics/order';
import { storyOf, type GameEvent } from '@/domain/journal/event';
import { describeClue, stages } from '@/domain/journal/clues';
import { describeConnection, otherEnd, touches } from '@/domain/world/connection';
import { describeCount } from '@/domain/journal/counter';
import { linesOf } from '@/domain/journal/controls';
import { today } from '@/domain/basics/dates';
import { discoveryTypes } from '@/domain/journal/entry-kinds';
import { openNotes, placeIdsOf, sortEntries, type Entry } from '@/domain/journal/entry';
import { canSolve } from '@/domain/journal/note-categories';
import { genres, ownerships, playStates, type Game, type PlayState } from '@/domain/games/game';
import { stateOf } from '@/domain/games/kinds';
import { goingLabel, goingOf } from '@/domain/sessions/going';
import { asMarkdown, nameOfLink, type LinkOwner } from '@/domain/journal/link';
import { sayFloor } from '@/domain/maps/floors';
import { readSheet } from '@/domain/maps/map';
import { labelsOn, shutDoors } from '@/domain/maps/map-words';
import { rewriteLinks, titleOf } from '@/domain/writing/markdown';
import { findTarget, gameNotes, targetsOf } from '@/domain/writing/notepad';
import { nameStamp } from '@/domain/maps/stamps';
import {
  createNamer,
  indented,
  inItem,
  oneLine,
  properties,
  prose,
  wikiLink,
  type Property,
} from '@/domain/files/obsidian';
import { aboutControls, photosAbout, wholeGame } from '@/domain/pictures/photo';
import { photoIdOf } from '@/domain/pictures/picture';
import { placeChain, placeTree } from '@/domain/world/place';
import { runTitle } from '@/domain/games/playthrough';
import {
  folderOfPath,
  idProperty,
  isNamedBy,
  tidy,
  titleOfPath,
  withoutTitle,
  writeFile,
} from '@/domain/files/vault-page';
import { thoughtKinds } from '@/domain/games/review';
import { starsOf, writeStars } from '@/domain/games/score';
import { notesOf, type Script } from '@/domain/writing/script';
import { describePlayTime } from '@/domain/sessions/session';
import { allMonths, type PlayedData } from '@/domain/games/year';

import type { Journal } from './journal';
import { drawingId } from './pictures-out';

/** Every path starts inside the folder that goes in the vault. */
export type ObsidianExport = {
  folder: string;
  notes: { path: string; text: string; page?: KeptPage }[];
  /** Read one at a time while writing, because all of them may not fit in memory. */
  pictures: { path: string; pictureId: string }[];
  games: number;
};

/** A page of a folder that is written in on both sides, in the parts that `writeFile` puts together. */
export type KeptPage = {
  /** Such as `entry/<id>`. The same for as long as the page is there. */
  id: string;
  /** What it is called in the app. */
  name: string;
  properties: string;
  /** What the app adds to the words. */
  block: string;
  /** The player's words. Null where the page has none that come back, such as the list of a game. */
  words: {
    /** As the app has them. Null when they are hidden, so that nothing of them leaves the app. */
    raw: string | null;
    /** With links that Obsidian can follow. */
    file: string;
  } | null;
};

/** How the folder looks right now, so that a page stays where the player put it. */
type KeptFolder = {
  /** Where a page is, without .md, for as long as it is still called that in the app. */
  find: (id: string, name: string) => string | null;
  /** Where it was last, whatever it is called now. */
  last: (id: string) => string | null;
  /** Paths that belong to something else. */
  taken: Iterable<string>;
};

/** Every property the app writes. Others in a file are the player's own. */
export const knownProperties: ReadonlySet<string> = new Set([
  idProperty,
  ...[
    'type',
    'name',
    'game',
    'aliases',
    'status',
    'side',
    'place',
    'groups',
    'former groups',
    'inside',
    'kind',
    'tab',
  ],
  ...['solved', 'stage', 'come back', 'places', 'characters', 'found', 'platform', 'genre', 'owned', 'stars'],
  ...[
    'progress',
    'story',
    'hours',
    'played',
    'finished',
    'last played',
    'favorite',
    'archived',
    'collections',
  ],
  ...['playthrough', 'cover', 'library'],
]);

/** Where notes without a game are. */
export const unsorted = 'Not sorted yet';

const day = (instant: string) => today(new Date(instant));
const isText = (text: string | null | undefined | false): text is string => Boolean(text);
const page = (...parts: (string | null | undefined | false)[]) => `${parts.filter(isText).join('\n\n')}\n`;
const section = (heading: string, lines: string[], gap = '\n') =>
  lines.length > 0 && `## ${heading}\n\n${lines.join(gap)}`;
const byAge = (a: { createdAt: string; id: string }, b: { createdAt: string; id: string }) =>
  inOrder(a.createdAt, b.createdAt) || inOrder(a.id, b.id);

/** Stands for the exported folder in a link, until it is known which note the link is in. */
const top = '\uE000';
/**
 * Links go from one note to the next, so they work when the folder is inside a vault
 * and also when it is the vault, which is what the Obsidian folder on an iPhone makes of it.
 */
const linksFrom = (path: string, text: string) =>
  text.replaceAll(`[[${top}/`, `[[${'../'.repeat(path.split('/').length - 1) || './'}`);

/** Nothing of it leaves the app. */
const hiddenWords: KeptPage['words'] = { raw: null, file: '' };

/** One file of the folder. For a folder that is kept up to date it also says which page it belongs to. */
function toNote(
  path: string,
  page_: Omit<KeptPage, 'properties' | 'block'>,
  values: Record<string, Property>,
  parts: Parameters<typeof page>,
  isKept: boolean,
): ObsidianExport['notes'][number] {
  const at = `${path}.md`;
  if (!isKept) return { path: at, text: linksFrom(at, page(properties(values), ...parts)) };
  const kept: KeptPage = {
    ...page_,
    properties: shortLinksFrom(at, properties({ ...values, [idProperty]: page_.id })),
    block: shortLinksFrom(at, parts.filter(isText).join('\n\n')),
    words: page_.words && { ...page_.words, file: shortLinksFrom(at, page_.words.file) },
  };
  const text = writeFile({ ...kept, before: tidy(kept.words?.file ?? ''), after: '' });
  return { path: at, text, page: kept };
}

/** The same by the shortest way, because the player sees these addresses while writing. */
const shortLinksFrom = (path: string, text: string) =>
  text.replace(new RegExp(`\\[\\[${top}/([^\\]|]+)`, 'g'), (_, target: string) => {
    const from = path.split('/').slice(0, -1);
    const to = target.split('/');
    while (from.length > 0 && to.length > 1 && from[0] === to[0]) {
      from.shift();
      to.shift();
    }
    return `[[${'../'.repeat(from.length) || './'}${to.join('/')}`;
  });

type Namer = ReturnType<typeof createNamer>;

/**
 * One game as a folder of linked notes. Like the readable copy it only asks for what a
 * screen may show, and leaves out anything whose name is hidden.
 */
async function writeGame(
  journal: Journal,
  game: Game,
  {
    home,
    nameFor,
    collections,
    played,
    kept,
  }: { home: string; nameFor: Namer; collections: string[]; played: PlayedData; kept?: KeptFolder },
): Promise<Pick<ObsidianExport, 'notes' | 'pictures'>> {
  // **Step 1: read everything about this game.**
  const { id } = game;
  const all = {
    entries: await journal.entries.list(id),
    places: await journal.places.list(id),
    people: await journal.people.list(id),
    connections: await journal.connections.list(id),
    maps: await journal.maps.list(id),
    photos: await journal.photos.list(id),
    drawings: await journal.sketches.list(id),
    links: await journal.links.list(id),
    achievements: await journal.achievements.list(id),
    events: await journal.events.list(id),
  };
  const [sessions, ownTabs, freeNotes, controls, runs, thoughts, copies, scripts, goings] = await Promise.all(
    [
      journal.sessions.list(id),
      journal.ownTabs.list(id),
      journal.games.findNotes(id),
      journal.games.findControls(id),
      journal.playthroughs.list(id),
      journal.reviews.list(id),
      journal.games.listCopies(id),
      journal.scripts.findAll(id),
      journal.goings.list(id),
    ],
  );

  // **Step 2: leave out what is hidden.** These files leave the app, so nothing hidden may be in them, not
  // even in the name of a link.
  const hidesText = new Set(all.entries.filter(({ hidden }) => hidden.includes('text')).map((e) => e.id));
  const hidesSteps = new Set(all.entries.filter(({ hidden }) => hidden.includes('steps')).map((e) => e.id));
  const entries = all.entries.filter(
    ({ id: own, parentId }) =>
      !hidesText.has(own) && !(parentId && (hidesText.has(parentId) || hidesSteps.has(parentId))),
  );
  const people = all.people.filter(({ hidden }) => !hidden.includes('name')).sort(byAge);
  const places = all.places
    .filter(({ id: own }) => !placeChain(own, all.places).some(({ hidden }) => hidden.includes('name')))
    .sort(byAge);
  const maps = all.maps.filter(({ hidden, pictureId }) => !hidden.includes('name') && pictureId).sort(byAge);
  // A note of its own for each, also for a plain one, so links have somewhere to go.
  const noted = entries.filter(({ kind, parentId }) => kind !== 'todo' && !parentId).sort(byAge);
  const called = (entry: Entry) =>
    entry.discoveryType === 'code' ? oneLine(entry.text) : titleOf(entry.text);

  // **Step 3: decide on the name of every file,** before writing any, because the notes link to each other.
  // `kept` is there for the switch that works both ways. Then a file the player moved or renamed in
  // Obsidian stays where it is.
  const stays = kept?.find(`game/${id}`, game.title);
  const lastFolder = folderOfPath(kept?.last(`game/${id}`) ?? '');
  const folder = stays
    ? folderOfPath(stays)
    : `${nameFor('Games/', game.title, lastFolder.replace(/\/$/, ''))}/`;
  const name = titleOfPath(stays ?? folder.slice(0, -1));
  /** Where a page goes. It stays in the folder it is in, and moves along when the game gets another name. */
  const pathFor = (key: string, called: string, inside: string, fresh = called): string => {
    const known = kept?.find(key, called);
    const last = known ?? kept?.last(key);
    if (!last) return nameFor(inside, fresh);
    const moves = lastFolder && lastFolder !== folder && last.startsWith(lastFolder);
    if (known && !moves) return known;
    const next = moves ? `${folder}${last.slice(lastFolder.length)}` : last;
    return nameFor(folderOfPath(next), known ? titleOfPath(known) : fresh, last);
  };
  const gamePath = stays ?? nameFor(folder, name, kept?.last(`game/${id}`));
  const journalPath = pathFor(`journal/${id}`, game.title, folder, `${name} - Journal`);
  /** What its file is called after, so a new name for the game or the script gives it a new one. */
  const calledScript = (script: Script) => `${game.title} - ${script.name}`;
  // The oldest keeps the short name, so a link to it still works after another one is started.
  const scriptPaths = scripts.map(({ script }, index) =>
    pathFor(
      `scripts/${script.id}`,
      calledScript(script),
      folder,
      index === 0 ? `${name} - Script` : `${name} - Script ${script.name}`,
    ),
  );
  const padPath = pathFor(`notes/${id}`, game.title, folder, `${name} - ${gameNotes}`);
  const pathOf = new Map<string, string>([
    ...people.map(
      (person) => [person.id, pathFor(`person/${person.id}`, person.name, `${folder}Characters/`)] as const,
    ),
    ...places.map(
      (place) => [place.id, pathFor(`place/${place.id}`, place.name, `${folder}Places/`)] as const,
    ),
    ...noted.map(
      (entry) => [entry.id, pathFor(`entry/${entry.id}`, called(entry), `${folder}Notes/`)] as const,
    ),
    ...maps.map((map) => [map.id, pathFor(`map/${map.id}`, map.name, `${folder}Maps/`)] as const),
  ]);
  // What each thing is called, and below how to link to it.
  const nameOf = new Map<string, string>([
    ...people.map((person) => [person.id, person.name] as const),
    ...places.map((place) => [place.id, place.name] as const),
    ...entries.map((entry) => [entry.id, called(entry)] as const),
  ]);
  /** A link to its note, its words when it has none, or null when it may not show. */
  const linkTo = (target: string | null, label?: string): string | null => {
    const name = target === null ? undefined : nameOf.get(target);
    if (target === null || name === undefined) return null;
    const path = pathOf.get(target);
    return path ? wikiLink(`${top}/${path}`, label ?? name) : prose(oneLine(label ?? name));
  };
  const targets = targetsOf({ entries, people, places });
  /** The player's own words, with their links going to the notes of this folder. */
  const words = (text: string) =>
    prose(rewriteLinks(text, (name, label) => linkTo(findTarget(targets, name)?.id ?? null, label)));
  /** For a page that is written in on both sides: only the links change, and those can be read back. */
  const wordsFor = (
    path: string,
    raw: string | null,
    isTitled: boolean,
    isCode = false,
  ): KeptPage['words'] => {
    const text = raw ?? '';
    const file = isTitled && isNamedBy(text, titleOfPath(path)) ? withoutTitle(text) : text;
    if (isCode) return { raw, file };
    const linked = rewriteLinks(file, (name, label, part) => {
      const path = pathOf.get(findTarget(targets, name)?.id ?? '');
      return path ? wikiLink(`${top}/${path}${part}`, label) : null;
    });
    return { raw, file: linked };
  };
  const itemWords = (text: string) => indented(words(text));
  const eventLine = ({ title, day: on, storyDate, notes: what, hidden }: GameEvent) => {
    if (hidden.includes('title')) return [];
    const at = on ?? storyDate;
    return [`- ${at ? `${words(at)}: ` : ''}${words(title)}`, ...(what ? [`  ${itemWords(what)}`] : [])];
  };
  const linksTo = (ids: string[]) => ids.map((target) => linkTo(target)).filter(isText);

  // Pictures get their place when the first note shows them, so one that no note shows isn't written.
  const pictures = new Map<string, string>();
  const show = (pictureId: string | null, what: string, width?: number): string | null => {
    if (!pictureId) return null;
    let path = pictures.get(pictureId);
    if (!path) {
      path = `${nameFor(`${folder}Pictures/`, `${Array.from(what).slice(0, 40).join('')} ${pictureId.slice(0, 8)}`)}.jpg`;
      pictures.set(pictureId, path);
    }
    return `![[${top}/${path}${width ? `|${width}` : ''}]]`;
  };
  /** One that was drawn on gets another name, so the picture of before is never taken for it. */
  const drawingsOf = ({ id: entryId, text }: Entry) =>
    all.drawings
      .filter((drawing) => drawing.entryId === entryId)
      .map(({ id: drawing, updatedAt }) => {
        const pictureId = drawingId(drawing, updatedAt);
        const name = `${Array.from(titleOf(text)).slice(0, 40).join('')} ${drawing.slice(0, 8)} ${pictureId.split('/').at(-1)}`;
        const path = pictures.get(pictureId) ?? `${nameFor(`${folder}Drawings/`, name)}.svg`;
        pictures.set(pictureId, path);
        return `![[${top}/${path}|400]]`;
      });
  const linksAbout = (owner: LinkOwner) =>
    all.links
      .filter(
        (link) =>
          link.hidden.length === 0 &&
          link.personId === owner.personId &&
          link.placeId === owner.placeId &&
          link.entryId === owner.entryId,
      )
      .map((link) => asMarkdown(link, oneLine(nameOfLink(link)).replace(/[[\]]/g, ' ')));
  const photosOf = (owner: LinkOwner, what: string) =>
    photosAbout(all.photos, owner)
      .filter(({ pictureId }) => pictureId)
      .map((photo) => [show(photo.pictureId, what, 400), photo.description && words(photo.description)])
      .map((parts) => parts.filter(isText));
  const extras = (owner: LinkOwner, what: string) => [
    section(
      'Photos',
      photosOf(owner, what).map((parts) => parts.join('\n')),
      '\n\n',
    ),
    section(
      'Links',
      linksAbout(owner).map((link) => `- ${link}`),
    ),
  ];
  const about = (part: Partial<LinkOwner>): LinkOwner => ({ ...wholeGame, ...part });

  const tabOf = ({ tabId }: Entry) => ownTabs.find((tab) => tab.id === tabId)?.name;
  /** One note as a line in a list, with what it is linked to. */
  const line = (entry: Entry): string => {
    const facts = [
      tabOf(entry),
      entry.counter.count !== null && prose(describeCount(entry.counter)),
      ...linksTo(placeIdsOf(entry)),
      ...linksTo(entry.personIds),
      ...linksTo([...new Set([entry.sourceId, ...entry.discoveryIds].filter(isText))]),
      day(entry.createdAt),
    ].filter(isText);
    const box = entry.kind === 'todo' ? `[${entry.doneAt ? 'x' : ' '}] ` : '';
    const owner = about({ entryId: entry.id });
    return [
      `- ${box}${itemWords(entry.text)}`,
      entry.details && `  ${itemWords(entry.details)}`,
      `  ${facts.join(' · ')}`,
      ...entry.reminders.flatMap(({ at, text }) => (text ? [`  - At ${at}: ${words(oneLine(text))}`] : [])),
      ...entry.steps
        .filter((step) => !hidesText.has(step.id))
        .map(
          (step) =>
            `  - [${step.doneAt ? 'x' : ' '}] ${words(oneLine(step.text))}${step.optional ? ' (optional)' : ''}`,
        ),
      ...linksAbout(owner).map((link) => `  - ${link}`),
      ...drawingsOf(entry).map((drawing) => `  - ${drawing}`),
      ...photosOf(owner, 'Photo').map((parts) => `  - ${parts.map(oneLine).join(' ')}`),
    ]
      .filter(isText)
      .join('\n');
  };

  // **Step 4: write the notes,** one kind after the other.
  const gameLink = wikiLink(`${top}/${gamePath}`, game.title);
  const notes: ObsidianExport['notes'] = [];
  const write = (
    path: string,
    {
      id: key,
      name: called,
      words: own = null,
    }: Pick<KeptPage, 'id' | 'name'> & { words?: KeptPage['words'] },
    values: Record<string, Property>,
    ...parts: Parameters<typeof page>
  ) => notes.push(toNote(path, { id: key, name: called, words: own }, values, parts, Boolean(kept)));
  /** What has its own room on a page that is written in on both sides. */
  const unlessKept = (text: string | null | false) => !kept && text;
  /** Said in full only where the file name had to drop something. */
  const headingOf = (own: string, text: string) =>
    unlessKept(pathOf.get(own)!.split('/').at(-1) !== text && `# ${words(oneLine(text))}`);
  /** Names a file can't have are still found by them. */
  const fullName = (own: string, text: string) =>
    kept && titleOfPath(pathOf.get(own)!) !== text ? text : null;

  // A page for each character and group.
  for (const person of people) {
    const owner = about({ personId: person.id });
    const members = people.filter(({ groupIds }) => groupIds.includes(person.id));
    write(
      pathOf.get(person.id)!,
      {
        id: `person/${person.id}`,
        name: person.name,
        words: person.hidden.includes('notes')
          ? hiddenWords
          : wordsFor(pathOf.get(person.id)!, person.notes ?? '', false),
      },
      {
        type: person.kind === 'group' ? 'group' : 'character',
        game: gameLink,
        aliases: [fullName(person.id, person.name), person.officialName, ...person.aliases].filter(isText),
        status: person.status,
        side: person.affiliation,
        place: linkTo(person.placeId),
        groups: linksTo(person.groupIds),
        'former groups': linksTo(person.formerGroupIds),
      },
      headingOf(person.id, person.name),
      show(photoIdOf(person.portrait), person.name, 240),
      person.description && words(person.description),
      person.firstMet && `**First met:** ${words(person.firstMet)}`,
      person.lastSeen && `**Last seen:** ${words(person.lastSeen)}`,
      unlessKept(person.notes && words(person.notes)),
      section(
        'Members',
        linksTo(members.map((member) => member.id)).map((link) => `- ${link}`),
      ),
      section(
        'Connections',
        all.connections
          .filter((connection) => touches(connection, person.id) && !connection.hidden.includes('label'))
          .flatMap((connection) => {
            const other = linkTo(otherEnd(connection, person.id));
            if (!other) return [];
            const arrow = !connection.points ? '–' : connection.fromId === person.id ? '→' : '←';
            const proof = linksTo(connection.entryIds);
            return [
              [
                `- ${arrow} ${other}: ${words(oneLine(describeConnection(connection)))}`,
                connection.notes && `  ${itemWords(connection.notes)}`,
                proof.length > 0 && `  Shown by: ${proof.join(', ')}`,
              ]
                .filter(isText)
                .join('\n'),
            ];
          }),
      ),
      ...extras(owner, person.name),
    );
  }

  // A page for each place.
  for (const place of places) {
    write(
      pathOf.get(place.id)!,
      {
        id: `place/${place.id}`,
        name: place.name,
        words: place.hidden.includes('notes')
          ? hiddenWords
          : wordsFor(pathOf.get(place.id)!, place.notes ?? '', false),
      },
      {
        type: 'place',
        game: gameLink,
        aliases: [fullName(place.id, place.name), ...place.aliases].filter(isText),
        inside: linkTo(place.parentId),
      },
      headingOf(place.id, place.name),
      unlessKept(place.notes && words(place.notes)),
      section(
        'Inside it',
        linksTo(places.filter(({ parentId }) => parentId === place.id).map((room) => room.id)).map(
          (link) => `- ${link}`,
        ),
      ),
      ...extras(about({ placeId: place.id }), place.name),
    );
  }

  // A page for each note. To-dos have none, and are listed on the game's page.
  for (const entry of noted) {
    const needs = [entry.needs && words(oneLine(entry.needs)), ...linksTo(entry.discoveryIds)].filter(isText);
    write(
      pathOf.get(entry.id)!,
      {
        id: `entry/${entry.id}`,
        name: called(entry),
        words: wordsFor(pathOf.get(entry.id)!, entry.text, true, entry.discoveryType === 'code'),
      },
      {
        type: 'note',
        game: gameLink,
        aliases: entry.aliases,
        kind: entry.discoveryType && discoveryTypes[entry.discoveryType],
        tab: tabOf(entry),
        solved: canSolve(entry) ? Boolean(entry.doneAt) : null,
        stage: entry.stage && !entry.doneAt && stages[entry.stage],
        'come back': entry.needsReturn && !entry.doneAt,
        places: linksTo(placeIdsOf(entry)),
        characters: linksTo(entry.personIds),
        found: day(entry.createdAt),
      },
      unlessKept(pathOf.get(entry.id)!.split('/').at(-1) !== entry.text && words(entry.text)),
      entry.details && words(entry.details),
      ...linksTo([entry.sourceId].filter(isText)).map((link) => `**About:** ${link}`),
      needs.length > 0 && `**Needs:** ${needs.join(', ')}`,
      entry.clues.map((clue) => `- ${itemWords(describeClue(clue))}`).join('\n'),
      entry.solution && `**It turned out:** ${words(entry.solution)}`,
      section('Drawings', drawingsOf(entry), '\n\n'),
      ...extras(about({ entryId: entry.id }), 'Photo'),
    );
  }

  // A page for each map, with what is on it in words.
  for (const map of maps) {
    const percent = (part: number) => `${Math.round(part * 100)}%`;
    write(
      pathOf.get(map.id)!,
      { id: `map/${map.id}`, name: map.name },
      { type: 'map', game: gameLink },
      // A picture file has no fog over it, so it would show what isn't explored yet.
      map.fog
        ? 'Parts of this map are still covered by fog in the app, so its picture is left out.'
        : readSheet(map.pictureId)
          ? 'Drawn in the app.'
          : show(map.pictureId, map.name),
      section(
        'Pins',
        map.pins.flatMap(({ target, x, y, floor }) => {
          const link = linkTo(target.id);
          return link
            ? [
                `- ${link}: ${percent(x)} across, ${percent(y)} down${floor === undefined ? '' : `, ${sayFloor(floor).toLowerCase()}`}`,
              ]
            : [];
        }),
      ),
      section(
        'Written on it',
        labelsOn(map).map(({ text }) => `- ${words(text)}`),
      ),
      section(
        'Come back to',
        shutDoors([map]).map(
          ({ door }) => `- ${nameStamp(door)}${door.needs ? `. Needs ${words(door.needs)}` : ''}`,
        ),
      ),
    );
  }

  // One page with every session, the newest first.
  if (sessions.length > 0) {
    write(
      journalPath,
      { id: `journal/${id}`, name: game.title },
      { type: 'journal', game: gameLink },
      ...[...sessions]
        .sort((a, b) => inOrder(b.playedAt, a.playedAt) || inOrder(a.id, b.id))
        .map((session) => {
          const next = session.nextStep ? words(session.nextStep) : linkTo(session.nextTodoId ?? null);
          const goals = session.goalIds.flatMap((goalId) => entries.filter((entry) => entry.id === goalId));
          return [
            `## ${[day(session.playedAt), session.minutes ? describePlayTime(session.minutes) : null].filter(isText).join(' · ')}`,
            session.place && `**Where:** ${words(session.place)}`,
            session.saveSlot && `**Save:** ${words(session.saveSlot)}`,
            session.doing && `**Doing:** ${words(session.doing)}`,
            session.accomplished && `**Got done:** ${words(session.accomplished)}`,
            session.notes && words(session.notes),
            next && `**Next:** ${next}`,
            goals.length > 0 &&
              `**Goals:** ${goals.map((goal) => `${words(oneLine(goal.text))}${goal.doneAt ? ' (done)' : ''}`).join(', ')}`,
          ]
            .filter(isText)
            .join('\n\n');
        }),
    );
  }

  // A page for each script. With the switch on, each part of it has a page as well, because those are
  // written in on both sides.
  for (const [index, { script, notes: forScript }] of scripts.entries()) {
    const listed = (partId: string | null) =>
      notesOf(forScript, partId)
        .filter(({ isHidden }) => !isHidden)
        .map(
          ({ sourceId, title, about: what, isUsed }) =>
            `- [${isUsed ? 'x' : ' '}] ${linkTo(sourceId) ?? prose(oneLine(title))} (${what})`,
        );
    write(
      scriptPaths[index],
      { id: `scripts/${script.id}`, name: calledScript(script) },
      { type: 'script', name: scripts.length > 1 ? script.name : null, game: gameLink },
      ...script.parts.map((part) => {
        const toUse = listed(part.id);
        // The free notes of the game are a page of their own for the same reason.
        if (kept) {
          const path = pathFor(`script/${part.id}`, part.title, `${folder}Script/`);
          write(
            path,
            { id: `script/${part.id}`, name: part.title, words: wordsFor(path, part.text, false) },
            { type: 'script', game: gameLink },
          );
          return [`## ${wikiLink(`${top}/${path}`, part.title)}`, toUse.join('\n')]
            .filter(isText)
            .join('\n\n');
        }
        return [
          `## ${prose(part.title)}`,
          part.text.trim() && words(part.text),
          toUse.length > 0 && `**Notes to use**\n\n${toUse.join('\n')}`,
        ]
          .filter(isText)
          .join('\n\n');
      }),
      section('Saved for the script', listed(null)),
    );
  }

  if (kept) {
    write(
      padPath,
      { id: `notes/${id}`, name: game.title, words: wordsFor(padPath, freeNotes, false) },
      { type: 'game notes', game: gameLink },
    );
  }

  // Last the page of the game itself, which leads to all the others.
  const sorted = sortEntries(entries.filter(({ kind }) => kind === 'todo'));
  const going = goingOf(sessions, goings, entries);
  const goingTo = going && !going.todo?.doneAt && (going.text ? words(going.text) : linkTo(going.todoId));
  const found = sortEntries(noted);
  const bullets = (list: { id: string }[]) => linksTo(list.map((item) => item.id)).map((link) => `- ${link}`);
  const cover = photoIdOf(game.cover);
  const coverImage = show(cover, 'Cover', 240);
  const current = runs.find(({ isCurrent }) => isCurrent);
  write(
    gamePath,
    { id: `game/${id}`, name: game.title },
    {
      type: 'game',
      aliases: [kept && name !== game.title && game.title, game.officialTitle].filter(isText),
      status: stateOf(game),
      platform: copies.map(({ platform }) => platform).filter(isText),
      genre: game.genre && genres[game.genre],
      owned: game.ownership && ownerships[game.ownership],
      stars: game.rating && starsOf(game.rating),
      progress: game.hidesProgress ? null : game.overall,
      story: game.hidesProgress ? null : game.story,
      hours: game.playMinutes > 0 ? Math.round(game.playMinutes / 6) / 10 : null,
      played: allMonths(game, played),
      finished: game.finishedOn,
      'last played': game.lastPlayedAt && day(game.lastPlayedAt),
      favorite: game.favorite,
      archived: Boolean(game.archivedAt),
      collections,
      playthrough: current && runs.length > 1 ? runTitle(current, runs) : null,
      cover: cover && `[[${top}/${pictures.get(cover)}]]`,
      library: wikiLink(`${top}/${home}`),
    },
    name !== game.title && `# ${prose(game.title)}`,
    coverImage,
    current &&
      runs.length > 1 &&
      `This is the playthrough called ${prose(runTitle(current, runs))}. The others aren't in this folder.`,
    sessions.length > 0 && wikiLink(`${top}/${journalPath}`, 'Journal of every session'),
    ...scripts.map(({ script }, index) =>
      wikiLink(`${top}/${scriptPaths[index]}`, scripts.length > 1 ? `Script: ${script.name}` : 'Script'),
    ),
    game.partRatings.length > 0 &&
      game.partRatings
        .map(({ name: part, ...rating }) => `${prose(part)}: ${writeStars(rating)}`)
        .join(' · '),
    game.review && section('Review', [words(game.review)]),
    section(
      'What I thought',
      thoughts.map(({ kind, day: on, text }) => `- ${thoughtKinds[kind]} (${on}): ${itemWords(text)}`),
    ),
    kept
      ? wikiLink(`${top}/${padPath}`, gameNotes)
      : freeNotes.trim() && section('Notes page', [words(freeNotes)]),
    section(
      'Controls',
      linesOf(controls).map((control) => `- ${control}`),
    ),
    section(
      'Photos of the controls',
      photosOf(aboutControls, 'Controls').map((parts) => parts.join('\n')),
      '\n\n',
    ),
    goingTo && section(goingLabel, [goingTo]),
    section('To do', sorted.todos.map(line)),
    section('Notes', bullets(openNotes(found))),
    section(
      'My own achievements',
      all.achievements
        .filter(({ hidden }) => !hidden.includes('title'))
        .map(({ title, notes: what, earnedOn }) =>
          [
            `- [${earnedOn ? 'x' : ' '}] ${words(title)}${earnedOn ? ` (earned ${earnedOn})` : ''}`,
            what && `  ${itemWords(what)}`,
          ]
            .filter(isText)
            .join('\n'),
        ),
    ),
    section('The story so far', storyOf(all.events).flatMap(eventLine)),
    section(
      'Events',
      all.events
        .filter(({ day }) => day)
        .sort((one, other) => inOrder(one.day!, other.day!))
        .flatMap(eventLine),
    ),
    section('Finished', [...sorted.finished.map(line), ...bullets(found.finished)]),
    section('Characters', bullets(people)),
    section(
      'Places',
      placeTree(places).map(({ place, depth }) => `${'  '.repeat(depth)}- ${linkTo(place.id)}`),
    ),
    section(
      'Maps',
      maps.map((map) => `- ${wikiLink(`${top}/${pathOf.get(map.id)}`, map.name)}`),
    ),
    ...extras(wholeGame, 'Photo'),
  );
  return { notes, pictures: [...pictures].map(([pictureId, path]) => ({ path, pictureId })) };
}

/**
 * The journal as a folder of linked notes for an Obsidian vault. The same journal always
 * gives the same files, so a second export only touches what changed.
 */
export async function obsidianExport(
  journal: Journal,
  folder: string,
  /** For a folder that is written in on both sides. Each page then also comes in its parts. */
  kept?: KeptFolder,
): Promise<ObsidianExport> {
  const nameFor = createNamer(kept?.taken);
  const home = kept?.find('home/all', folder) ?? nameFor('', folder);
  // Oldest first, so a new game or character never takes the name of an older one.
  const games = (await journal.games.list()).sort(byAge);
  const collections = await journal.collections.list();
  const played = await journal.years.read();
  const notes: ObsidianExport['notes'] = [];
  const pictures: ObsidianExport['pictures'] = [];
  const shelves = new Map<PlayState, string[]>();
  for (const game of games) {
    const written = await writeGame(journal, game, {
      played,
      home,
      nameFor,
      kept,
      collections: collections.filter(({ gameIds }) => gameIds.includes(game.id)).map(({ name }) => name),
    });
    notes.push(...written.notes);
    pictures.push(...written.pictures);
    const path = written.notes.at(-1)!.path.replace(/\.md$/, '');
    const shelf = shelves.get(game.playState) ?? [];
    shelves.set(game.playState, [...shelf, `- ${wikiLink(`${top}/${path}`, game.title)}`]);
  }
  const waiting = await journal.inbox.list();
  const unfiled = !kept
    ? []
    : [...waiting].sort(byAge).map(({ id, text }) => {
        const name = titleOf(text);
        const path =
          kept.find(`thought/${id}`, name) ?? nameFor(`${unsorted}/`, name, kept.last(`thought/${id}`));
        const file = isNamedBy(text, titleOfPath(path)) ? withoutTitle(text) : text;
        notes.push(
          toNote(path, { id: `thought/${id}`, name, words: { raw: text, file } }, { type: 'note' }, [], true),
        );
        return `- ${wikiLink(`${top}/${path}`, name)}`;
      });
  const library = { id: 'home/all', name: folder, words: null };
  notes.push(
    toNote(
      home,
      library,
      { type: 'library' },
      [
        kept
          ? `Your game journal keeps its notes here. What you write in the notes shows in the app the next time you open it, and the other way around. A new note in the Notes folder of a game goes to that game, and one in ${unsorted} waits there for a game. To-dos, maps, play time and the lists on these pages come from the app.`
          : 'This folder comes from your game journal. Exporting again brings it up to date. A note you changed here is never overwritten: if the journal has news for it, yours is kept next to it as "(my changes)".',
        ...(['playing', 'started', 'onHold', 'notStarted', 'beaten', 'dropped'] as const).map((state) =>
          section(playStates[state], shelves.get(state) ?? []),
        ),
        section(
          'Not sorted into a game yet',
          kept ? unfiled : waiting.map(({ text }) => `- ${inItem(text)}`),
        ),
      ],
      Boolean(kept),
    ),
  );
  return {
    folder,
    notes,
    pictures,
    games: games.length,
  };
}
