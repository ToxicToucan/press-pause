import { setTimeout as wait } from 'node:timers/promises';

import { act, renderRouter, screen } from 'expo-router/testing-library';

import { openJournal, type Journal } from '@/storage/journal';

import { digest, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';
import { dice, Player } from './player';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));

/** Everything on the page that can be read or heard. */
function wordsOf(node: unknown): string[] {
  if (typeof node === 'string') return [node];
  if (Array.isArray(node)) return node.flatMap(wordsOf);
  if (!node || typeof node !== 'object') return [];
  const { props = {}, children } = node as { props?: Record<string, unknown>; children?: unknown };
  const said = [
    'accessibilityLabel',
    'accessibilityHint',
    'aria-label',
    'value',
    'placeholder',
    'defaultValue',
  ];
  return [
    ...said.flatMap((name) => (typeof props[name] === 'string' ? [props[name]] : [])),
    ...wordsOf(children),
  ];
}

/** Every page of a game, for everything that is in it. */
async function pagesOf(journal: Journal, id: string): Promise<string[]> {
  const ids = async (from: { list: (gameId: string) => Promise<{ id: string }[]> }) =>
    (await from.list(id)).slice(0, 4).map((record) => record.id);
  const {
    entries,
    people,
    places,
    photos,
    sketches,
    maps,
    connections,
    achievements,
    events,
    links,
    ownTabs,
    sessions,
    reviews,
  } = journal;
  const each = async (from: Parameters<typeof ids>[0], toPage: (id: string) => string) =>
    (await ids(from)).map(toPage);
  const tabs = [
    'notes',
    'note',
    'misc',
    'mystery',
    'item',
    'power',
    'puzzle',
    'code',
    'place',
    'person',
    'script',
  ];
  const parts = (await journal.scripts.find(id)).script?.parts.slice(0, 3) ?? [];
  return [
    '',
    ...tabs.map((tab) => `?tab=${tab}`),
    ...(await each(ownTabs, (tab) => `?tab=${tab}`)),
    ...[
      'edit',
      'recap',
      'timeline',
      'timeline?view=story',
      'event-form',
      'event-form?story=yes',
      'going',
      'goals',
      'listen',
      'start',
      'stop',
      'stop?ended=paused',
      'time',
      'rating',
      'thoughts',
      'controls',
      'focus',
    ],
    ...[
      'months',
      'months?year=2024',
      'picture',
      'runs',
      'run-form',
      'share',
      'tabs',
      'tab-form',
      'layout',
      'copy',
      'connections',
      'board',
      'write',
    ],
    ...['connection', 'link', 'map-form', 'person-form', 'place-form', 'achievement-form'],
    ...['item', 'power', 'place', 'person'].map((kind) => `from-picture?kind=${kind}`),
    ...(await each(entries, (entry) => `write?entry=${entry}`)),
    ...(await each(entries, (entry) => `read?entry=${entry}`)),
    ...(await each(sessions, (session) => `read?session=${session}`)),
    ...(await each(connections, (connection) => `read?connection=${connection}`)),
    ...(await each(achievements, (achievement) => `read?achievement=${achievement}`)),
    ...(await each(events, (event) => `read?event=${event}`)),
    ...(await each(events, (event) => `event-form?event=${event}`)),
    ...(await each(reviews, (thought) => `read?thought=${thought}`)),
    ...['script-new', 'script-part', 'script-add', 'script-share', 'read?about=script'],
    ...parts.flatMap((part) => [`script-part?part=${part.id}`, `script-add?part=${part.id}`]),
    ...['read?about=review', 'read?about=notepad', 'read?entry=nobody'],
    ...(await each(entries, (entry) => `hide?kind=entry&record=${entry}`)),
    ...(await each(entries, (entry) => `web-search?entry=${entry}`)),
    ...(await each(entries, (entry) => `write?kind=discovery&source=${entry}`)),
    ...(await each(people, (person) => `person/${person}`)),
    ...(await each(people, (person) => `person-form?person=${person}`)),
    ...(await each(places, (place) => `place/${place}`)),
    ...(await each(places, (place) => `place-form?place=${place}`)),
    ...(await each(photos, (photo) => `photo?photo=${photo}`)),
    'draw',
    ...(await each(entries, (entry) => `draw?entry=${entry}`)),
    ...(await each(sketches, (sketch) => `draw?sketch=${sketch}`)),
    ...(await each(maps, (map) => `map?map=${map}`)),
    ...(await each(maps, (map) => `map-form?map=${map}`)),
    ...(await each(maps, (map) => `map-convert?map=${map}`)),
    ...(await each(maps, (map) => `map-text?map=${map}&at=0.5,0.5`)),
    ...(await each(maps, (map) => `pin?map=${map}&x=0.5&y=0.5`)),
    ...(await each(connections, (connection) => `connection?connection=${connection}`)),
    ...(await each(achievements, (achievement) => `achievement-form?achievement=${achievement}`)),
    ...(await each(links, (link) => `link?link=${link}`)),
    ...(await each(links, (link) => `guide?link=${link}`)),
    ...(await each(links, (link) => `guide-notes?link=${link}`)),
  ]
    .map((page) => `/game/${id}${page.startsWith('?') || !page ? page : `/${page}`}`)
    .concat(
      [
        '',
        '&tab=place',
        `&page=notes/${id}`,
        '&page=entry/nobody',
        '&page=script/nobody',
        ...parts.map((part) => `&page=script/${part.id}`),
        ...(await each(entries, (entry) => `&page=entry/${entry}`)),
        ...(await each(people, (person) => `&page=person/${person}`)),
        ...(await each(places, (place) => `&page=place/${place}`)),
      ].map((page) => `/notepad?game=${id}${page}`),
    );
}

const mainPages = [
  ...[
    '/',
    '/inbox',
    '/player',
    '/player-look',
    '/more',
    '/search',
    '/notepad',
    '/deleted',
    '/numbers',
    '/pick',
    '/year',
    '/year-add',
    '/up-next',
    '/to-dos',
    '/photos',
    '/descriptions',
  ],
  ...[
    '/collections',
    '/collection',
    '/memo',
    '/shared',
    '/backup',
    '/spreadsheet',
    '/obsidian',
    '/sync',
    '/game-page',
    '/shelves',
    '/sections',
    '/layouts',
  ],
  ...['/look', '/timer', '/album', '/scripts', '/lock', '/about', '/keys'],
  ...[
    '/colors',
    '/voice',
    '/voice-memos',
    '/siri',
    '/move',
    '/try-out',
    '/writing',
    '/other-apps',
    '/report',
    '/add-game',
    '/privacy',
    '/credits',
  ],
];

/** Pages to write on and the tabs of a game, where a box takes the room that is left. */
const filled = /^\/(inbox|report)$|\/(write|stop|controls|thoughts|place-form)$|^\/game.*tab=/;

const seeds = Number(process.env.SEEDS ?? 1);
const first = Number(process.env.FIRST_SEED ?? 1);

it.each(Array.from({ length: seeds }, (_, index) => first + index))(
  'opens every page of a messy journal, with a way out and no spoilers, seed %i',
  async (seed) => {
    let time = Date.now() - 20 * 86_400_000;
    let count = 0;
    const rolls = dice(seed);
    const journal = await openJournal(openNodeDriver(path()), {
      now: () => new Date(time),
      newId: () => `id-${++count}`,
      digest,
    });
    const player = new Player(journal, rolls, () => {
      time += Math.floor(rolls.roll() * 600_000) + 1;
    });
    for (let step = 0; step < 300; step++) await player.step();
    const secrets = await player.secrets();
    const games = await journal.games.list();
    const [loose] = await journal.inbox.list();
    const pages = [
      ...mainPages,
      `/unfiled?note=${loose?.id}`,
      `/notepad?page=thought/${loose?.id}`,
      `/unfiled-form?note=${loose?.id}`,
    ];
    for (const { id } of games.slice(0, seeds > 1 ? 2 : 1)) pages.push(...(await pagesOf(journal, id)));
    await journal.close();
    mockOpen.mockImplementation(async () => openNodeDriver(path()));

    const problems: string[] = [];
    const errors = jest.spyOn(console, 'error').mockImplementation((...said) => {
      problems.push(said.map(String).join(' ').slice(0, 400));
    });
    // Pages that slide up say so when they are opened by themselves.
    const warnings = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    for (const page of pages) {
      const before = problems.length;
      await renderRouter('./src/app', { initialUrl: page });
      for (let turn = 0; turn < 12; turn++) await act(() => wait(5));
      const shown = wordsOf(screen.toJSON()).join(' | ');
      if (/didn't open|Something went wrong|problem on this page/.test(shown)) problems.push('an error');
      if (!screen.queryAllByRole('button').length && !screen.queryAllByRole('tab').length)
        problems.push('no way out');
      if (filled.test(page) && !screen.queryAllByTestId('page-end').length)
        problems.push('no box that takes the room that is left');
      for (const { text, about } of secrets) {
        const at = shown.indexOf(text);
        if (at >= 0) problems.push(`shows ${about}: ${shown.slice(at - 100, at + 40)}`);
      }
      for (let at = before; at < problems.length; at++) problems[at] = `${page}: ${problems[at]}`;
      await screen.unmount();
    }
    errors.mockRestore();
    warnings.mockRestore();
    expect(problems).toEqual([]);
  },
  240_000,
);
