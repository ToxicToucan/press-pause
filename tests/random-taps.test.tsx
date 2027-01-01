/**
 * Taps and writes on the screens in random order, on a messy journal, and checks that nothing breaks. It finds
 * what only happens after a strange order of taps. More rounds with `FIRST_SEED=1 SEEDS=20`.
 */

import { setTimeout as wait } from 'node:timers/promises';

import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { openJournal } from '@/storage/journal';

import { digest, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';
import { dice, Player } from './player';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));

const roles = ['button', 'tab', 'checkbox', 'radio', 'switch', 'link', 'menuitem'] as const;
const seeds = Number(process.env.SEEDS ?? 1);
const first = Number(process.env.FIRST_SEED ?? 1);
const steps = Number(process.env.STEPS ?? 60);

const settle = async (turns = 4) => {
  for (let turn = 0; turn < turns; turn++) await act(() => wait(4));
};

it.each(Array.from({ length: seeds }, (_, index) => first + index))(
  'keeps working whatever is tapped, seed %i',
  async (seed) => {
    let time = Date.now() - 20 * 86_400_000;
    let count = 0;
    const rolls = dice(seed);
    const { roll, pick } = rolls;
    const tools = { now: () => new Date(time), newId: () => `id-${++count}`, digest };
    const journal = await openJournal(openNodeDriver(path()), tools);
    const player = new Player(journal, rolls, () => {
      time += Math.floor(roll() * 600_000) + 1;
    });
    for (let step = 0; step < 120; step++) await player.step();
    const games = await journal.games.list();
    await journal.close();
    let driver = openNodeDriver(path());
    mockOpen.mockImplementation(async () => (driver = openNodeDriver(path())));

    const started = Date.now() - 1000;
    const problems: string[] = [];
    const done: string[] = [];
    const say = (what: string) =>
      problems.push(`${what.slice(0, 600)}\n   after ${done.slice(-8).join(' > ')}`);
    const errors = jest.spyOn(console, 'error').mockImplementation((...said) => {
      const text = said.map(String).join(' ');
      // Only a real phone can put the cursor in a field.
      if (!text.startsWith('dispatchCommand was called')) say(text);
    });
    const warnings = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const inGame = [
      '',
      '?tab=notes',
      '?tab=person',
      '?tab=place',
      '?tab=script',
      '/timeline',
      '/runs',
      '/map-form',
    ];
    const more = [
      '/going',
      '/stop',
      '/time',
      '/rating',
      '/controls',
      '/goals',
      '/layout',
      '/tabs',
      '/connections',
    ];
    const around = [
      '/',
      '/more',
      '/inbox',
      '/player',
      '/collections',
      '/to-dos',
      '/year',
      '/pick',
      '/shelves',
    ];
    const others = [
      '/notepad',
      '/search',
      '/photos',
      '/scripts',
      '/deleted',
      '/layouts',
      '/sections',
      '/up-next',
    ];
    const game = pick(games).id;
    const pages = [...around, ...others, ...[...inGame, ...more].map((page) => `/game/${game}${page}`)];
    await renderRouter('./src/app', { initialUrl: pick(pages) });
    await settle(8);
    for (let step = 0; step < steps; step++) {
      const fields = screen.queryAllByDisplayValue(/^[^]*$/).filter((one) => one.props.editable !== false);
      // Share waits for a picture of the page, which only a real screen can draw.
      const taps = roles
        .flatMap((role) => screen.queryAllByRole(role))
        .filter((one) => textOf(one).trim() !== 'Share');
      if (fields.length > 0 && roll() < 0.3) {
        const field = pick(fields);
        const text = pick([
          'Nyx',
          '',
          ' ',
          '12',
          '-1',
          '**a** [[b]]',
          '🙂',
          '2026-01-02',
          "x'); --",
          'line\nline',
        ]);
        done.push(`write "${text}" in ${field.props.accessibilityLabel ?? field.props.placeholder}`);
        await fireEvent.changeText(field, text);
        if (roll() < 0.3) await fireEvent(field, 'submitEditing');
      } else if (taps.length > 0) {
        const one = pick(taps);
        const name = one.props.accessibilityLabel ?? '';
        done.push(`${one.props.accessibilityRole ?? one.props.role} ${name || textOf(one)}`);
        const how = roll();
        if (how < 0.08) await fireEvent(one, 'longPress');
        else if (how < 0.2) {
          // Again before the first one is saved, as an impatient player does.
          await fireEvent.press(one);
          await fireEvent.press(one).catch(() => undefined);
          done.push('again');
        } else await fireEvent.press(one);
      } else {
        say('Nothing to tap');
        break;
      }
      await settle(roll() < 0.3 ? 1 : 4);
      const shown = textOf(screen.toJSON());
      if (/Something went wrong|problem on this page/.test(shown)) {
        say(`An error page: ${shown.slice(0, 300)}`);
        break;
      }
      const odd = /undefined|\bNaN\b|\[object|Invalid Date/.exec(shown);
      if (odd) say(`Shows ${shown.slice(Math.max(0, odd.index - 60), odd.index + 40)}`);
      const trouble = /didn.t work|couldn.t be saved|could not/i.exec(shown);
      if (trouble && process.env.LOUD)
        say(`Says ${shown.slice(Math.max(0, trouble.index - 60), trouble.index + 60)}`);
    }
    await settle(8);
    // The sample game saves many things at one moment.
    const isOneByOne = !done.some((step) => /sample/i.test(step));
    for (const table of isOneByOne
      ? ['entries', 'games', 'people', 'places', 'sessions', 'achievements']
      : []) {
      const rows = (await driver.all(`SELECT * FROM ${table} ORDER BY created_at`, [])) as Row[];
      rows.forEach((row, at) => {
        const before = rows[at - 1];
        const apart = Date.parse(row.created_at) - Date.parse(before?.created_at);
        const isNew = Date.parse(row.created_at) > started;
        // All but what every row has of its own.
        const bare = ({ id: _, position: __, created_at: ___, updated_at: ____, ...rest }: Row) =>
          JSON.stringify(rest);
        if (isNew && apart < 200 && bare(row) === bare(before)) say(`Saved twice in ${table}: ${bare(row)}`);
      });
    }
    await screen.unmount();
    await settle(4);
    expect(await driver.all('PRAGMA foreign_key_check', []).catch(() => [])).toEqual([]);
    errors.mockRestore();
    warnings.mockRestore();
    if (process.env.LOUD)
      process.stderr.write(
        `SEED ${seed}: ${done.length} steps\n${problems.map((p) => `P ${p}`).join('\n')}\n`,
      );
    expect(problems).toEqual([]);
  },
  240_000,
);

type Row = { id: string; position?: number; created_at: string; updated_at?: string };

/** All the words in a part of the screen. */
function textOf(node: unknown): string {
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(textOf).join(' ');
  if (!node || typeof node !== 'object') return '';
  return textOf((node as { children?: unknown }).children);
}
