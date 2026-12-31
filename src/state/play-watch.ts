/** Connects the timer that watches games on a PC to the sessions in the journal. Used only by the Windows app. */
import { Listeners } from '@/domain/basics/listeners';
import { bare } from '@/domain/world/person';
import {
  minutesOf,
  usualRules,
  whyWords,
  type LeftOut,
  type PlayStatus,
  type WatchedGame,
  type WatchSettings,
} from '@/domain/sessions/play-watch';
import type { Journal } from '@/storage/journal';

/** What the Windows app around this page offers. */
export type PlayWatch = {
  follow: (listener: (status: PlayStatus) => void) => () => void;
  /** Pauses or starts the timer of the game that runs. Answers when that was. */
  hold: (isHeld: boolean) => Promise<number>;
  settings: () => Promise<WatchSettings>;
  save: (settings: WatchSettings) => Promise<void>;
  /** A game that was being timed when the app was last closed, and when it was last seen. */
  leftOver: () => Promise<{ journalId: string; at: number } | null>;
  /** Starts a game, by its key in the settings. */
  play: (key: string) => Promise<void>;
  /** Asks which program a game is. False when the player closed the window. */
  pick: (game: { journalId: string; name: string }) => Promise<boolean>;
};

type Tauri = {
  core: { invoke: <T>(name: string, args?: object) => Promise<T> };
  event: { listen: <T>(name: string, heard: (event: { payload: T }) => void) => Promise<() => void> };
};

/**
 * The part of the PC app that notices which game runs, as functions with names. Every line hands the
 * question on to the program.
 */
const connect = ({ core, event }: Tauri): PlayWatch => ({
  follow: (listener) => {
    const stop = event.listen<PlayStatus>('play', ({ payload }) => listener(payload));
    return () => void stop.then((end) => end());
  },
  hold: (isHeld) => core.invoke('hold', { isHeld }),
  settings: () => core.invoke('play_settings'),
  save: (settings) => core.invoke('save_play_settings', { settings }),
  leftOver: () => core.invoke('left_over'),
  play: (key) => core.invoke('play_game', { key }),
  pick: ({ journalId, name }) => core.invoke('pick_game', { journalId, name }),
});

const tauri = (globalThis as { __TAURI__?: Tauri }).__TAURI__;

/** Watches the games on a PC. Null everywhere but in the Windows app. */
export const playWatch: PlayWatch | null = tauri ? connect(tauri) : null;

/** What the page about the timer shows. */
export type Watched = { status: PlayStatus | null; settings: WatchSettings | null; leftOut: LeftOut[] };

type Say = (message: string, undo: () => Promise<unknown>, label: string) => void;

/** A session of many hours would otherwise ask whether someone still plays. */
const confirmEvery = 30 * 60_000;

export type Follower = ReturnType<typeof followPlay>;

/**
 * Keeps the journal's own timer in step with the game that runs. The journal stays the one that counts:
 * this only does what the buttons on a game's page do, and Press Pause there holds the watch too.
 * `show` brings up the page of a game that just opened.
 */
export function followPlay(journal: Journal, watch: PlayWatch, say: Say, show?: (id: string) => void) {
  const { games, playTime } = journal;
  let watched: Watched = { status: null, settings: null, leftOut: [] };
  const listeners = new Listeners();
  const tell = (change: Partial<Watched>) => {
    watched = { ...watched, ...change };
    listeners.tell();
  };

  let open: { key: string; id: string; title: string; timer: 'playing' | 'paused' | 'held' | null } | null =
    null;
  /** What was said before the last Press Pause is out of date. */
  let from = 0;
  let confirmedAt = 0;

  // One thing after another, or a pause could be saved before the start it belongs to.
  let work: Promise<unknown> = Promise.resolve();
  let stopped = false;
  const next = (step: () => Promise<unknown>) => {
    work = work.then(() => (stopped ? undefined : step())).catch(() => undefined);
    return work;
  };

  const saveSettings = async (change: (settings: WatchSettings) => WatchSettings) => {
    const settings = change(watched.settings ?? (await watch.settings()));
    await watch.save(settings);
    tell({ settings });
  };

  /** The same game in the journal, added when it isn't there yet. */
  async function find({ key, name, journalId, rules }: WatchedGame) {
    const linked = journalId ? await games.find(journalId) : null;
    if (linked) return linked;
    const all = await games.list();
    const same = all.find(({ title }) => bare(title) === bare(name));
    const game = same ?? (await games.add({ title: name, platform: 'PC' }));
    await saveSettings((settings) => ({
      ...settings,
      games: { ...settings.games, [key]: { name, isGame: true, rules, journalId: game.id } },
    }));
    if (!same) say(`Added ${name} to your journal`, () => notAGame(key), 'Not a game');
    return game;
  }

  const notAGame = (key: string) =>
    next(async () => {
      await saveSettings((settings) => {
        const { name = '', rules = usualRules, journalId = null } = settings.games[key] ?? {};
        return {
          ...settings,
          games: { ...settings.games, [key]: { name, rules, journalId, isGame: false } },
        };
      });
    });

  /** Counts time that was left out after all. */
  const giveBack = (part: LeftOut) =>
    next(async () => {
      const known = watched.leftOut.find(({ from: start }) => start === part.from);
      if (!known) return;
      await playTime.moveSitting(part.gameId, minutesOf(known, Date.now()));
      tell({
        leftOut: watched.leftOut.flatMap((other) => {
          if (other !== known) return [other];
          // While it is still paused, only what comes after this is left out from now on.
          return known.until === null ? [{ ...known, from: Date.now() }] : [];
        }),
      });
    });

  const endPause = (at: number) =>
    tell({ leftOut: watched.leftOut.map((part) => (part.until === null ? { ...part, until: at } : part)) });

  async function hear(status: PlayStatus) {
    tell({ status });
    const { game, phase, closed } = status;
    if (closed && open?.key === closed.key) {
      if (open.timer === 'playing') await playTime.pause(open.id, new Date(closed.endedAt));
      // What comes after the game has closed was never left out.
      if (watched.leftOut.some(({ until }) => until === null)) endPause(status.at);
      open = null;
    }
    if (!game || !phase || status.at < from) return;
    if (open?.key !== game.key) {
      const { id, title } = await find(game);
      open = { key: game.key, id, title, timer: null };
      tell({ leftOut: [] });
      if (watched.settings?.opens !== false) show?.(id);
    }
    const { id, title, timer } = open;
    if (phase.is === 'playing') {
      if (timer !== 'playing') {
        const result = await playTime.start(id);
        // Another game's timer was left on for hours. Its page asks about that.
        if (!result.started) return;
        open.timer = 'playing';
        confirmedAt = status.at;
        endPause(status.at);
      } else if (status.at - confirmedAt > confirmEvery) {
        confirmedAt = status.at;
        await playTime.keepGoing(id);
      }
    } else if (phase.is === 'paused' && timer !== 'paused') {
      open.timer = 'paused';
      if (timer === 'playing') await playTime.pause(id, new Date(phase.since));
      const part: LeftOut = { gameId: id, from: phase.since, until: null, why: phase.why };
      tell({ leftOut: [...watched.leftOut, part] });
      say(`Paused ${title}: ${whyWords[phase.why]}`, () => giveBack(part), 'I was playing');
    } else if (phase.is === 'held') {
      open.timer = 'held';
    }
  }

  /** The player may have used the buttons in the journal. */
  async function compare() {
    if (!open?.timer) return;
    const runs = (await playTime.running())?.gameId === open.id;
    if (runs === (open.timer === 'playing')) return;
    // A player who turned the clock off has sessions without a running timer.
    from = await watch.hold(!runs);
    open.timer = runs ? 'playing' : 'held';
    if (runs) endPause(from);
  }

  void next(async () => {
    const left = await watch.leftOver();
    if (left) await playTime.pause(left.journalId, new Date(left.at));
    tell({ settings: await watch.settings() });
  });
  const ends = [
    watch.follow((status) => void next(() => hear(status))),
    journal.onChange(() => void next(compare)),
  ];

  return {
    stop: () => {
      stopped = true;
      for (const end of ends) end();
    },
    subscribe: listeners.add,
    read: () => watched,
    change: (change: (settings: WatchSettings) => WatchSettings) => next(() => saveSettings(change)),
    notAGame,
    giveBack,
    play: watch.play,
    /** Not one of the steps in line, because the timer would wait until the player has picked. */
    pick: async (game: { journalId: string; name: string }) => {
      if (await watch.pick(game)) tell({ settings: await watch.settings() });
    },
  };
}
