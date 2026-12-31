/** Decides what the widget, the Island and the Lock Screen may show. */

import { contrast } from '@/theme/cover-colors';
import type { Palette } from '@/theme/theme';

import { withoutHiddenText, type Entry } from '@/domain/journal/entry';
import type { Game } from '@/domain/games/game';
import type { SavedGoing } from '@/domain/sessions/going';
import type { Place } from '@/domain/world/place';
import { asksAt, runningPlay, sittingLength, type PlayTime } from '@/domain/sessions/play-time';
import { buildRecap } from '@/domain/sessions/recap';
import type { Session } from '@/domain/sessions/session';

/**
 * What the widget, the Island and the Lock Screen may know. The names are those in
 * modules/glance/ios/Shared.swift. Times are in milliseconds, lengths in seconds.
 */
export type GlanceClock = {
  id: string;
  isRunning: boolean;
  countsFrom: number;
  length: number;
  asksAt: number | null;
};

export type GlanceContent = {
  gameId: string | null;
  title: string | null;
  nextLabel: string | null;
  next: string | null;
  clock: GlanceClock | null;
  /** The shades of its pixel art, when it has no cover of its own. */
  scene: string | null;
  light: GlanceColors;
  dark: GlanceColors;
};

export type GlanceColors = ReturnType<typeof glanceColors>;

/** The Island is black in every theme, and a light theme's colors can disappear on it. */
export const readableOnBlack = (...choices: [string, ...string[]]) =>
  choices.find((color) => contrast(color, '#000000') >= 4.5) ?? '#ffffff';

/** The few colors of a theme that are used outside the app. */
export const glanceColors = ({ colors, covers, titleBar }: Palette, scene: keyof Palette['covers']) => ({
  background: colors.background,
  surface: colors.surface,
  header: colors.header,
  line: colors.line,
  // A solid title bar has its own fill, so the color of its title may not show on a window.
  title: titleBar === 'solid' ? colors.text : colors.mainTitle,
  edge: titleBar === 'solid' ? colors.mainLine : colors.mainTitle,
  shadow: colors.shadow,
  text: colors.text,
  textMuted: colors.textMuted,
  accent: colors.accent,
  playing: colors.accent,
  onPlaying: colors.onAccent,
  paused: colors.textMuted,
  onPaused: colors.surface,
  playingOnBlack: readableOnBlack(colors.accent, colors.onAccent, colors.surface),
  pausedOnBlack: readableOnBlack(colors.textMuted, colors.background, colors.surface),
  scene: covers[scene],
});

/** The open session, or null. It says when to count from, so the answer stays the same while time passes. */
export function glanceClock(time: PlayTime, now: number): GlanceClock | null {
  if (!time.sitting) return null;
  const running = runningPlay(time);
  const length = sittingLength(time, now);
  if (!running) {
    return {
      id: time.sitting.id,
      isRunning: false,
      countsFrom: 0,
      length: Math.floor(length / 1000),
      asksAt: null,
    };
  }
  return {
    // Saying "still playing" counts as a new stretch, because iOS ends the old activity after eight hours.
    id: [running.id, running.confirmedAt].filter(Boolean).join('/'),
    isRunning: true,
    countsFrom: now - length,
    length: 0,
    asksAt: asksAt(running),
  };
}

/** Long enough for a widget, which cuts it off by itself. */
const mostLetters = 200;

/**
 * What to do next, in the player's own words: where they said they were going, else the first open to-do, else
 * where they stopped. Takes records whose hidden parts are gone, and leaves out what only says "Hidden to-do".
 */
export function glanceNext(
  sessions: Session[],
  entries: Entry[],
  places: Place[],
  goings: SavedGoing[] = [],
) {
  const { sections } = buildRecap(sessions, withoutHiddenText(entries), places, goings);
  for (const wanted of ['next', 'todos', 'stopped'] as const) {
    const section = sections.find(({ id }) => id === wanted);
    if (section) {
      const [{ text, count }] = section.lines;
      const whole = count ? `${text} (${count})` : text;
      return { nextLabel: section.label, next: Array.from(whole).slice(0, mostLetters).join('') };
    }
  }
  return { nextLabel: null, next: null };
}

/**
 * Everything the widget is given, in one flat record. The widget runs without the app, so it can't look
 * anything up.
 */
export const glanceContent = (
  game: Pick<Game, 'id' | 'title'> | null,
  about: { next: ReturnType<typeof glanceNext>; clock: GlanceClock | null; scene: string | null } | null,
  colors: { light: GlanceColors; dark: GlanceColors },
): GlanceContent => ({
  gameId: game?.id ?? null,
  title: game?.title ?? null,
  nextLabel: about?.next.nextLabel ?? null,
  next: about?.next.next ?? null,
  clock: about?.clock ?? null,
  scene: about?.scene ?? null,
  ...colors,
});
