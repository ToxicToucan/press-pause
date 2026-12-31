/** A game, or all of them, as plain text to read. It only has what a screen may show. */

import { inOrder, inTitleOrder } from '@/domain/basics/order';
import { storyOf } from '@/domain/journal/event';
import { describeClue, stages, whatItNeeds } from '@/domain/journal/clues';
import { linesOf } from '@/domain/journal/controls';
import { describeConnection } from '@/domain/world/connection';
import { describeCount } from '@/domain/journal/counter';
import { discoveryTypes } from '@/domain/journal/entry-kinds';
import { openNotes, placeIdsOf, sortEntries, withoutHiddenText, type Entry } from '@/domain/journal/entry';
import { canSolve } from '@/domain/journal/note-categories';
import type { Game } from '@/domain/games/game';
import { stateOf } from '@/domain/games/kinds';
import { goingOf, nextOf, wordsOfGoing } from '@/domain/sessions/going';
import { asMarkdown, type LinkOwner } from '@/domain/journal/link';
import { readMarkdown, toWords, wordsBetween } from '@/domain/writing/markdown';
import { placeTree, visiblePlacePath } from '@/domain/world/place';
import { runTitle } from '@/domain/games/playthrough';
import { thoughtKinds } from '@/domain/games/review';
import { writeStars } from '@/domain/games/score';
import { describePlayTime } from '@/domain/sessions/session';

import type { Journal } from './journal';

const line = (text: string) => text.replace(/\s*\n\s*/g, ' ').trim();
/** The player's own, on one line, where the signs of Markdown would mean nothing. */
const words = (text: string) => line(toWords(text));
/** A longer text under its item in a list. It keeps its lines, lists and looks, moved in to belong there. */
const under = (text: string): string[] =>
  readMarkdown(text).flatMap((one) => {
    const typed = text.slice(one.from, one.to);
    if (!typed.trim()) return [];
    // A large line or a quote can't start inside an item everywhere, so these become words.
    if (one.kind !== 'heading' && one.kind !== 'quote') return [`  ${typed}`];
    const said = wordsBetween(text, [one], one.words, one.to);
    return [one.kind === 'heading' ? `  **${said}**` : `  ${said}`];
  });
/**
 * The day of a moment where the player is, such as 2026-12-31. `toISOString` would give the day in London.
 */
const day = (instant: string) => {
  const date = new Date(instant);
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-');
};

/**
 * One game as text to read or share. It only asks for what a screen may show, and
 * leaves out anything whose name is hidden, so it doesn't say that it exists.
 */
async function readableGame(journal: Journal, game: Game): Promise<string> {
  const { id } = game;
  const [
    entries,
    sessions,
    places,
    people,
    links,
    ownTabs,
    page,
    controls,
    achievements,
    events,
    runs,
    thoughts,
    connections,
    scripts,
    goings,
  ] = await Promise.all([
    journal.entries.list(id),
    journal.sessions.list(id),
    journal.places.list(id),
    journal.people.list(id),
    journal.links.list(id),
    journal.ownTabs.list(id),
    journal.games.findNotes(id),
    journal.games.findControls(id),
    journal.achievements.list(id),
    journal.events.list(id),
    journal.playthroughs.list(id),
    journal.reviews.list(id),
    journal.connections.list(id),
    journal.scripts.findAll(id),
    journal.goings.list(id),
  ]);
  // Everything hidden is taken out first, and what follows only uses these lists.
  const placeOf = (placeId: string | null) => visiblePlacePath(placeId, places);
  const visible = withoutHiddenText(entries);
  const known = people.filter(({ hidden }) => !hidden.includes('name'));

  /** A link about someone whose name is hidden can give that name away. */
  const isAboutShown = ({ personId, placeId, entryId }: LinkOwner) =>
    (!personId || known.some((person) => person.id === personId)) &&
    (!placeId || placeOf(placeId) !== null) &&
    (!entryId || visible.some((entry) => entry.id === entryId));

  // The text is put together from the top down. `add` leaves a heading out when there is nothing under it.
  const parts: string[] = [`# ${line(game.title)}`];
  const add = (heading: string, lines: string[]) => {
    if (lines.length > 0) parts.push(`## ${heading}\n\n${lines.join('\n')}`);
  };
  // One line that says how it stands with the game.
  const facts = [
    stateOf(game),
    game.platform,
    !game.hidesProgress && game.overall !== null && `${game.overall}% done`,
    game.rating && writeStars(game.rating),
    game.playMinutes > 0 && `${describePlayTime(game.playMinutes)} played`,
  ].filter(Boolean);
  parts.push(facts.join(' · '));
  const current = runs.find(({ isCurrent }) => isCurrent);
  if (current && runs.length > 1) {
    parts.push(`Playthrough: ${line(runTitle(current, runs))}. Others aren't in this text.`);
  }
  if (game.partRatings.length > 0) {
    parts.push(
      game.partRatings.map(({ name, ...rating }) => `${line(name)}: ${writeStars(rating)}`).join(' · '),
    );
  }
  if (game.review) parts.push(game.review);
  add(
    'What I thought',
    thoughts.map(({ kind, day: on, text }) => `- ${thoughtKinds[kind]} (${on}): ${words(text)}`),
  );
  if (page.trim()) parts.push(`## Notes page\n\n${page.trim()}`);
  add(
    'Controls',
    linesOf(controls).map((control) => `- ${line(control)}`),
  );

  /** One note or to-do as a line of the text, with what belongs to it. */
  const written = (entry: Entry) => {
    const about = [
      ownTabs.find((tab) => tab.id === entry.tabId)?.name,
      entry.discoveryType && discoveryTypes[entry.discoveryType],
      entry.stage && !entry.doneAt && stages[entry.stage],
      entry.counter.count !== null && describeCount(entry.counter),
      ...known.filter((person) => entry.personIds.includes(person.id)).map(({ name }) => name),
      ...placeIdsOf(entry).map(placeOf),
      day(entry.createdAt),
    ].filter(Boolean);
    // An item with a hidden name isn't mentioned at all.
    const needs = whatItNeeds(entry, visible);
    const box = entry.kind !== 'todo' && !canSolve(entry) ? '' : entry.doneAt ? '[x] ' : '[ ] ';
    // Only its first line fits in the list. A code stays whole, because every sign counts there.
    const [first, ...rest] =
      entry.discoveryType === 'code' ? [line(entry.text)] : entry.text.trim().split('\n');
    return [
      `- ${box}${entry.discoveryType === 'code' ? first : words(first)} (${about.join(', ')})`,
      ...under(rest.join('\n')),
      ...(entry.details ? under(entry.details) : []),
      ...(needs ? [`  Needs: ${words(needs)}`] : []),
      ...(entry.aliases.length > 0 ? [`  Also called: ${line(entry.aliases.join(', '))}`] : []),
      ...entry.clues.map((clue) => `  ${words(describeClue(clue))}`),
      ...(entry.solution ? [`  It turned out: ${words(entry.solution)}`] : []),
      ...entry.steps
        .filter((step) => !entries.some((other) => other.id === step.id && other.hidden.includes('text')))
        .map((step) => `  - [${step.doneAt ? 'x' : ' '}] ${words(step.text)}`),
    ].join('\n');
  };
  // What is still open comes first, because that is what someone who reads this wants to know.
  const open = sortEntries(visible);
  const going = goingOf(sessions, goings, visible);
  if (going && !going.todo?.doneAt) add('Where I was going', [`- ${line(wordsOfGoing(going))}`]);
  add('To do', open.todos.map(written));
  add('Notes', openNotes(open).map(written));
  add('Finished', open.finished.map(written));

  add(
    'My own achievements',
    achievements
      .filter(({ hidden }) => !hidden.includes('title'))
      .map(({ title, notes, earnedOn }) =>
        [
          `- [${earnedOn ? 'x' : ' '}] ${line(title)}${earnedOn ? ` (earned ${earnedOn})` : ''}`,
          ...(notes ? [`  ${words(notes)}`] : []),
        ].join('\n'),
      ),
  );

  add(
    'The story so far',
    storyOf(events)
      .filter(({ hidden }) => !hidden.includes('title'))
      .map(({ title, storyDate, notes }) =>
        [
          `- ${storyDate ? `${line(storyDate)}: ` : ''}${line(title)}`,
          ...(notes ? [`  ${words(notes)}`] : []),
        ].join('\n'),
      ),
  );
  add(
    'Events',
    events
      .filter(({ day, hidden }) => day && !hidden.includes('title'))
      .sort((one, other) => inOrder(one.day!, other.day!))
      .map(({ title, day, notes }) =>
        [`- ${day}: ${line(title)}`, ...(notes ? [`  ${words(notes)}`] : [])].join('\n'),
      ),
  );

  add(
    'Where I left off',
    sessions.flatMap((session) => {
      const { playedAt, place, doing, accomplished, notes, saveSlot } = session;
      const next = nextOf(session, visible);
      const said = [
        place,
        doing,
        accomplished,
        notes,
        saveSlot && `Save: ${saveSlot}`,
        next && `Next: ${next}`,
      ]
        .filter((text): text is string => Boolean(text))
        .map(words);
      return said.length > 0 ? [`- ${day(playedAt)}: ${said.join('. ')}`] : [];
    }),
  );
  add(
    'Characters',
    known.map((person) => {
      const about = [
        ...[person.officialName, ...person.aliases].filter(Boolean),
        person.status,
        person.affiliation,
        placeOf(person.placeId),
        person.description,
        person.notes,
      ].filter((text): text is string => Boolean(text));
      return `- **${line(person.name)}**${about.length > 0 ? `: ${about.map(words).join('. ')}` : ''}`;
    }),
  );
  // A connection only shows when both of its people do.
  const nameOf = (personId: string) => known.find((person) => person.id === personId)?.name;
  add(
    'Connections',
    connections.flatMap((connection) => {
      const [from, to] = [nameOf(connection.fromId), nameOf(connection.toId)];
      if (!from || !to || connection.hidden.includes('label')) return [];
      const notes = connection.notes ? `. ${words(connection.notes)}` : '';
      return [
        `- ${line(from)} ${connection.points ? '→' : '–'} ${line(to)}: ${describeConnection(connection)}${notes}`,
      ];
    }),
  );
  add(
    'Places',
    placeTree(places)
      .filter(({ place }) => placeOf(place.id))
      .map(({ place }) => `- ${placeOf(place.id)}${place.notes ? `: ${words(place.notes)}` : ''}`),
  );
  add(
    'Links',
    links
      .filter((link) => link.hidden.length === 0 && isAboutShown(link))
      .map((link) => `- ${asMarkdown(link)}`),
  );
  for (const { script } of scripts) {
    const said = script.parts.filter(({ text }) => text.trim());
    if (said.length === 0) continue;
    const texts = said.map(({ title, text }) => `### ${line(title)}\n\n${text.trim()}`);
    const heading = scripts.length > 1 ? `Script: ${line(script.name)}` : 'Script';
    parts.push(`## ${heading}\n\n${texts.join('\n\n')}`);
  }
  return parts.filter(Boolean).join('\n\n');
}

/** Every game, or one. Photos are left out, because this is only text. */
export async function readableCopy(journal: Journal, gameId?: string): Promise<string> {
  const games = (await journal.games.list())
    .filter(({ id }) => !gameId || id === gameId)
    .sort((a, b) => inTitleOrder(a.title, b.title));
  const texts: string[] = [];
  for (const game of games) texts.push(await readableGame(journal, game));
  return `${texts.join('\n\n---\n\n')}\n`;
}
