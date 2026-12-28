import { describeClue, stages } from '@/domain/clues';
import { describeConnection, otherEnd, touches } from '@/domain/connection';
import { describeCount } from '@/domain/counter';
import { linesOf } from '@/domain/controls';
import { today } from '@/domain/dates';
import { discoveryTypes, openNotes, placeIdsOf, sortEntries, type Entry } from '@/domain/entry';
import { canSolve } from '@/domain/finds';
import { genres, ownerships, playStates, type Game, type PlayState } from '@/domain/game';
import { stateOf } from '@/domain/kinds';
import { goingLabel, goingOf } from '@/domain/going';
import { addressOf, nameOfLink, type LinkOwner } from '@/domain/link';
import { sayFloor } from '@/domain/floors';
import { readSheet } from '@/domain/map';
import { labelsOn, shutDoors } from '@/domain/map-words';
import { rewriteLinks, titleOf } from '@/domain/markdown';
import { findTarget, targetsOf } from '@/domain/notepad';
import { nameStamp } from '@/domain/stamps';
import { createNamer, indented, inItem, oneLine, properties, prose, wikiLink } from '@/domain/obsidian';
import { photosAbout, wholeGame } from '@/domain/photo';
import { photoIdOf } from '@/domain/picture';
import { placeChain, placeTree } from '@/domain/place';
import { runTitle } from '@/domain/playthrough';
import { thoughtKinds } from '@/domain/review';
import { starsOf, writeStars } from '@/domain/score';
import { notesOf } from '@/domain/script';
import { describePlayTime } from '@/domain/session';
import { allMonths, type PlayedData } from '@/domain/year';

import type { Journal } from './journal';

/** Every path starts inside the folder that goes in the vault. */
export type ObsidianExport = {
  folder: string;
  notes: { path: string; text: string }[];
  /** Read one at a time while writing, because all of them may not fit in memory. */
  pictures: { path: string; pictureId: string }[];
  games: number;
};

const day = (instant: string) => today(new Date(instant));
const isText = (text: string | null | undefined | false): text is string => Boolean(text);
const page = (...parts: (string | null | undefined | false)[]) => `${parts.filter(isText).join('\n\n')}\n`;
const section = (heading: string, lines: string[], gap = '\n') =>
  lines.length > 0 && `## ${heading}\n\n${lines.join(gap)}`;
const byAge = (a: { createdAt: string; id: string }, b: { createdAt: string; id: string }) =>
  a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);

/** Stands for the exported folder in a link, until it is known which note the link is in. */
const top = '\uE000';
/**
 * Links go from one note to the next, so they work when the folder is inside a vault
 * and also when it is the vault, which is what the Obsidian folder on an iPhone makes of it.
 */
const linksFrom = (path: string, text: string) =>
  text.replaceAll(`[[${top}/`, `[[${'../'.repeat(path.split('/').length - 1) || './'}`);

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
  }: { home: string; nameFor: Namer; collections: string[]; played: PlayedData },
): Promise<Pick<ObsidianExport, 'notes' | 'pictures'>> {
  const { id } = game;
  const all = {
    entries: await journal.entries.list(id),
    places: await journal.places.list(id),
    people: await journal.people.list(id),
    connections: await journal.connections.list(id),
    maps: await journal.maps.list(id),
    photos: await journal.photos.list(id),
    links: await journal.links.list(id),
    achievements: await journal.achievements.list(id),
  };
  const [
    sessions,
    ownTabs,
    freeNotes,
    controls,
    runs,
    thoughts,
    copies,
    scripts,
    goings,
  ] = await Promise.all([
    journal.sessions.list(id),
    journal.ownTabs.list(id),
    journal.games.findNotes(id),
    journal.games.findControls(id),
    journal.playthroughs.list(id),
    journal.reviews.list(id),
    journal.games.listCopies(id),
    journal.scripts.findAll(id),
    journal.goings.list(id),
  ]);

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

  const folder = `${nameFor('Games/', game.title)}/`;
  const name = folder.slice('Games/'.length, -1);
  const gamePath = `${folder}${name}`;
  const journalPath = `${folder}${name} - Journal`;
  // The oldest keeps the short name, so a link to it still works after another one is started.
  const scriptPaths = scripts.map(({ script }, index) =>
    index === 0 ? `${folder}${name} - Script` : nameFor(folder, `${name} - Script ${script.name}`),
  );
  const pathOf = new Map<string, string>([
    ...people.map((person) => [person.id, nameFor(`${folder}Characters/`, person.name)] as const),
    ...places.map((place) => [place.id, nameFor(`${folder}Places/`, place.name)] as const),
    ...noted.map((entry) => [entry.id, nameFor(`${folder}Notes/`, called(entry))] as const),
    ...maps.map((map) => [map.id, nameFor(`${folder}Maps/`, map.name)] as const),
  ]);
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
  const itemWords = (text: string) => indented(words(text));
  const linksTo = (ids: string[]) => ids.map((target) => linkTo(target)).filter(isText);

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
  const linksAbout = (owner: LinkOwner) =>
    all.links
      .filter(
        (link) =>
          link.hidden.length === 0 &&
          link.personId === owner.personId &&
          link.placeId === owner.placeId &&
          link.entryId === owner.entryId,
      )
      .map(
        (link) =>
          `[${oneLine(nameOfLink(link)).replace(/[[\]]/g, ' ')}](${addressOf(link).replace(/[()]/g, (mark) => (mark === '(' ? '%28' : '%29'))})`,
      );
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
      ...photosOf(owner, 'Photo').map((parts) => `  - ${parts.map(oneLine).join(' ')}`),
    ]
      .filter(isText)
      .join('\n');
  };

  const gameLink = wikiLink(`${top}/${gamePath}`, game.title);
  const notes: ObsidianExport['notes'] = [];
  const write = (path: string, ...parts: Parameters<typeof page>) =>
    notes.push({ path: `${path}.md`, text: page(...parts) });
  /** Said in full only where the file name had to drop something. */
  const headingOf = (own: string, text: string) =>
    pathOf.get(own)!.split('/').at(-1) !== text && `# ${words(oneLine(text))}`;

  for (const person of people) {
    const owner = about({ personId: person.id });
    const members = people.filter(({ groupIds }) => groupIds.includes(person.id));
    write(
      pathOf.get(person.id)!,
      properties({
        type: person.kind === 'group' ? 'group' : 'character',
        game: gameLink,
        aliases: [person.officialName, ...person.aliases].filter(isText),
        status: person.status,
        side: person.affiliation,
        place: linkTo(person.placeId),
        groups: linksTo(person.groupIds),
        'former groups': linksTo(person.formerGroupIds),
      }),
      headingOf(person.id, person.name),
      show(photoIdOf(person.portrait), person.name, 240),
      person.description && words(person.description),
      person.firstMet && `**First met:** ${words(person.firstMet)}`,
      person.lastSeen && `**Last seen:** ${words(person.lastSeen)}`,
      person.notes && words(person.notes),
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

  for (const place of places) {
    write(
      pathOf.get(place.id)!,
      properties({ type: 'place', game: gameLink, inside: linkTo(place.parentId) }),
      headingOf(place.id, place.name),
      place.notes && words(place.notes),
      section(
        'Inside it',
        linksTo(places.filter(({ parentId }) => parentId === place.id).map((room) => room.id)).map(
          (link) => `- ${link}`,
        ),
      ),
      ...extras(about({ placeId: place.id }), place.name),
    );
  }

  for (const entry of noted) {
    const needs = [entry.needs && words(oneLine(entry.needs)), ...linksTo(entry.discoveryIds)].filter(isText);
    write(
      pathOf.get(entry.id)!,
      properties({
        type: 'note',
        game: gameLink,
        kind: entry.discoveryType && discoveryTypes[entry.discoveryType],
        tab: tabOf(entry),
        solved: canSolve(entry) ? Boolean(entry.doneAt) : null,
        stage: entry.stage && !entry.doneAt && stages[entry.stage],
        'come back': entry.needsReturn && !entry.doneAt,
        places: linksTo(placeIdsOf(entry)),
        characters: linksTo(entry.personIds),
        found: day(entry.createdAt),
      }),
      pathOf.get(entry.id)!.split('/').at(-1) !== entry.text && words(entry.text),
      entry.details && words(entry.details),
      needs.length > 0 && `**Needs:** ${needs.join(', ')}`,
      entry.clues.map((clue) => `- ${itemWords(describeClue(clue))}`).join('\n'),
      entry.solution && `**It turned out:** ${words(entry.solution)}`,
      ...extras(about({ entryId: entry.id }), 'Photo'),
    );
  }

  for (const map of maps) {
    const percent = (part: number) => `${Math.round(part * 100)}%`;
    write(
      pathOf.get(map.id)!,
      properties({ type: 'map', game: gameLink }),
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

  if (sessions.length > 0) {
    write(
      journalPath,
      properties({ type: 'journal', game: gameLink }),
      ...[...sessions]
        .sort((a, b) => b.playedAt.localeCompare(a.playedAt) || a.id.localeCompare(b.id))
        .map((session) => {
          const next = session.nextStep ? words(session.nextStep) : linkTo(session.nextTodoId ?? null);
          const goals = session.goalIds.flatMap((goalId) => entries.filter((entry) => entry.id === goalId));
          return [
            `## ${[day(session.playedAt), session.minutes ? describePlayTime(session.minutes) : null].filter(isText).join(' · ')}`,
            session.place && `**Where:** ${words(session.place)}`,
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
      properties({ type: 'script', name: scripts.length > 1 ? script.name : null, game: gameLink }),
      ...script.parts.map((part) => {
        const toUse = listed(part.id);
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
    properties({
      type: 'game',
      aliases: [game.officialTitle].filter(isText),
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
    }),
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
    freeNotes.trim() && section('Notes page', [words(freeNotes)]),
    section(
      'Controls',
      linesOf(controls).map((control) => `- ${control}`),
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
export async function obsidianExport(journal: Journal, folder: string): Promise<ObsidianExport> {
  const nameFor = createNamer();
  const home = nameFor('', folder);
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
      collections: collections.filter(({ gameIds }) => gameIds.includes(game.id)).map(({ name }) => name),
    });
    notes.push(...written.notes);
    pictures.push(...written.pictures);
    const path = written.notes.at(-1)!.path.replace(/\.md$/, '');
    const shelf = shelves.get(game.playState) ?? [];
    shelves.set(game.playState, [...shelf, `- ${wikiLink(`${top}/${path}`, game.title)}`]);
  }
  const waiting = await journal.inbox.list();
  notes.push({
    path: `${home}.md`,
    text: page(
      properties({ type: 'library' }),
      'This folder comes from your game journal. Exporting again brings it up to date. A note you changed here is never overwritten: if the journal has news for it, yours is kept next to it as "(my changes)".',
      ...(['playing', 'started', 'onHold', 'notStarted', 'beaten', 'dropped'] as const).map((state) =>
        section(playStates[state], shelves.get(state) ?? []),
      ),
      section(
        'Not sorted into a game yet',
        waiting.map(({ text }) => `- ${inItem(text)}`),
      ),
    ),
  });
  return {
    folder,
    notes: notes.map(({ path, text }) => ({ path, text: linksFrom(path, text) })),
    pictures,
    games: games.length,
  };
}
