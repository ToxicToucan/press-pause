/** Tells the widget, the Island and the Lock Screen what is new after each save. */

import { requireOptionalNativeModule, type NativeModule } from 'expo';

import { widgetArt } from '@/components/pictures/widget-art';
import {
  glanceClock,
  glanceColors,
  glanceContent,
  glanceNext,
  type GlanceContent,
} from '@/domain/app/glance';
import { nowPlaying, toNowPicked } from '@/domain/games/library';
import { cropOf, photoIdOf, type Crop } from '@/domain/pictures/picture';
import type { Journal } from '@/storage/journal';
import { resolveTheme, toThemeChoice } from '@/theme/themes';

declare class Glance extends NativeModule {
  show(json: string): void;
  canShare(): boolean;
}

/**
 * The timer in the Island and on the Lock Screen, and the Home Screen widget. From modules/glance.
 * Null where the app was built without it, such as Expo Go. Nothing here leaves the phone.
 */
export const glance = requireOptionalNativeModule<Glance>('Glance');

export type Sent = {
  content: GlanceContent;
  cover: (Crop & { data: string }) | null;
  /** The Island and the Lock Screen. The widget is the player's to add or remove. */
  isLive: boolean;
  isNamedWhenLocked: boolean;
};

/** Gathers what the widget and the Island show now. */
export async function readGlance(journal: Journal, now = Date.now()): Promise<Sent> {
  const { games, playTime, sessions, goings, entries, places, photos, settings } = journal;
  const [all, running, open, picked, theme, island, named, timer] = await Promise.all([
    games.list(),
    playTime.running(),
    playTime.openGames(),
    settings.get('nowPicked'),
    settings.get('theme'),
    settings.get('islandTimer'),
    settings.get('namedWhenLocked'),
    settings.get('timer'),
  ]);
  // The timer outside the app is always about the game it counts for.
  const game = nowPlaying(all, running?.gameId, open, running ? null : toNowPicked(picked))[0] ?? null;
  const photoId = photoIdOf(game?.cover ?? null);
  const photo = photoId ? await photos.findSmall(photoId) : null;
  const art = game && widgetArt(game);
  const about = game && {
    next: glanceNext(
      await sessions.list(game.id),
      await entries.list(game.id),
      await places.list(game.id),
      await goings.list(game.id),
    ),
    clock: running || timer !== 'off' ? glanceClock(await playTime.find(game.id), now) : null,
    scene: photo ? null : art!.cells,
  };
  const palette = art?.palette ?? 'light';
  const choice = toThemeChoice(theme);
  return {
    content: glanceContent(game, about, {
      light: glanceColors(resolveTheme(choice, false), palette),
      dark: glanceColors(resolveTheme(choice, true), palette),
    }),
    cover: photo && { data: photo.data, ...cropOf(game!.cover) },
    isLive: island !== 'off',
    isNamedWhenLocked: named === 'on',
  };
}

/** Several saves often come together. */
const settles = 150;

/** Tells iOS about the current game now and after every change. Returns a way to stop. */
export function followJournal(journal: Journal, target: Pick<Glance, 'show'> | null = glance): () => void {
  if (!target) return () => undefined;
  let timer: ReturnType<typeof setTimeout>;
  let last = '';
  let latest = 0;
  let stopped = false;
  const send = () => {
    const request = ++latest;
    readGlance(journal)
      .then((sent) => {
        const json = JSON.stringify(sent);
        if (stopped || request !== latest || json === last) return;
        last = json;
        target.show(json);
      })
      // The app works the same without it, and the next save tries again.
      .catch(() => undefined);
  };
  const soon = () => {
    clearTimeout(timer);
    timer = setTimeout(send, settles);
  };
  soon();
  const unsubscribe = journal.onChange(soon);
  return () => {
    stopped = true;
    clearTimeout(timer);
    unsubscribe();
  };
}
