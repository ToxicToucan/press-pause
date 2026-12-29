/**
 * What is on the picture for a friend. Never words from the journal, because they could give the
 * story away.
 */

import type { Achievement } from '@/domain/journal/achievement';
import type { Game, PlayState } from '@/domain/games/game';
import { runKinds, type Run } from '@/domain/games/playthrough';
import { describeStars, type Rating } from '@/domain/games/score';
import { describePlayTime } from '@/domain/sessions/session';
import { textWidth } from './year-picture';

/** What the player can leave off a picture of a game. Saved values. Labels can change, these can't. */
export const friendParts = {
  cover: 'Picture',
  stars: 'Stars',
  time: 'Time played',
  day: 'Day finished',
  achievements: 'Achievements',
  progress: 'Percentages',
} as const;
export type FriendPart = keyof typeof friendParts;

export const toLeftOut = (saved: string | null): FriendPart[] =>
  (saved ?? '').split(',').filter((part): part is FriendPart => part in friendParts);

/** The longest message that goes on it. */
export const longestWords = 140;

const headings: Record<PlayState, string> = {
  notStarted: 'Not started yet',
  started: 'Tried it',
  playing: 'Now playing',
  onHold: 'On hold',
  beaten: 'Finished!',
  dropped: 'Dropped',
};

export type FriendPicture = {
  heading: string;
  title: string;
  /** Lines under the title, such as the platform. */
  about: string[];
  hasCover: boolean;
  rating: Rating | null;
  /** Null when none was written down or the player keeps it off. */
  minutes: number | null;
  /** A day such as 2026-12-24. */
  finishedOn: string | null;
  /** How many the player earned. Null when there are none. */
  achievements: number | null;
  bars: { label: string; percent: number }[];
  /** Written for this picture alone. */
  words: string | null;
};

type Input = {
  game: Game;
  /** Every playthrough of the game. */
  runs: Run[];
  achievements: Achievement[];
  leftOut: FriendPart[];
  words: string;
};

/**
 * What a picture of one game tells a friend: titles, numbers and the message typed for it. Never
 * anything else from the journal, not even the name of an achievement or a playthrough, because
 * those can give the story away. Percentages the player hides in the app stay off it too.
 */
export function friendPicture({ game, runs, achievements, leftOut, words }: Input): FriendPicture {
  const shows = (part: FriendPart) => !leftOut.includes(part);
  // Progress and stars are about the playthrough that is open, so its time is as well.
  const run = runs.length > 1 ? runs.find(({ isCurrent }) => isCurrent) : undefined;
  const minutes = run ? run.playMinutes : game.playMinutes;
  const earned = achievements.filter(({ earnedOn, hidden }) => earnedOn && hidden.length === 0).length;
  const bars = [
    { label: 'Story', percent: game.story },
    { label: 'Overall', percent: game.overall },
  ].filter((bar): bar is FriendPicture['bars'][number] => bar.percent !== null);
  return {
    heading: headings[game.playState],
    title: game.title,
    about: [game.platform, run && runKinds[run.kind]].filter((line): line is string => Boolean(line)),
    hasCover: shows('cover'),
    rating: shows('stars') ? game.rating : null,
    minutes: shows('time') && minutes > 0 ? minutes : null,
    finishedOn: shows('day') ? game.finishedOn : null,
    achievements: shows('achievements') && earned > 0 ? earned : null,
    bars: shows('progress') && !game.hidesProgress ? bars : [],
    words: words.replace(/\s+/g, ' ').trim() || null,
  };
}

/** The parts this game has something for, so nobody is asked about an empty one. */
export function partsWithSomething(input: Omit<Input, 'leftOut' | 'words'>): FriendPart[] {
  const all = friendPicture({ ...input, leftOut: [], words: '' });
  const has: Record<FriendPart, boolean> = {
    cover: true,
    stars: all.rating !== null,
    time: all.minutes !== null,
    day: all.finishedOn !== null,
    achievements: all.achievements !== null,
    progress: all.bars.length > 0,
  };
  return (Object.keys(friendParts) as FriendPart[]).filter((part) => has[part]);
}

/** The month and day in short, and the year, because a picture has little room. */
export function shortDay(day: string): { day: string; year: string | null } {
  if (day.length === 4) return { day, year: null };
  const date = new Date(`${day.length === 7 ? `${day}-01` : day}T00:00:00Z`);
  return {
    day: date.toLocaleDateString(undefined, {
      month: 'short',
      ...(day.length === 10 && { day: 'numeric' as const }),
      timeZone: 'UTC',
    }),
    year: day.slice(0, 4),
  };
}

export const describeEarned = (count: number) => (count === 1 ? 'achievement' : 'achievements');

/** Everything on it in words, for VoiceOver. */
export function describeFriendPicture(picture: FriendPicture): string {
  const { heading, title, about, rating, minutes, finishedOn, achievements, bars, words } = picture;
  const day = finishedOn && shortDay(finishedOn);
  return [
    heading.replace('!', ''),
    title,
    ...about,
    rating && describeStars(rating),
    minutes !== null && `${describePlayTime(minutes)} played`,
    day && `Finished ${[day.day, day.year].filter(Boolean).join(', ')}`,
    achievements !== null && `${achievements} ${describeEarned(achievements)}`,
    ...bars.map(({ label, percent }) => `${label} ${percent}%`),
    words,
  ]
    .filter(Boolean)
    .join('. ');
}

/** Breaks text into lines, because a picture can't wrap. A word longer than a line is cut in two. */
export function wrapText(text: string, room: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (let word of text.split(/\s+/).filter(Boolean)) {
    if (line && textWidth(`${line} ${word}`) <= room) {
      line += ` ${word}`;
      continue;
    }
    if (line) lines.push(line);
    while (textWidth(word) > room) {
      let start = '';
      for (const letter of Array.from(word)) {
        if (start && textWidth(start + letter) > room) break;
        start += letter;
      }
      // One letter always goes, so this ends in a very narrow space as well.
      if (start === word) break;
      lines.push(start);
      word = word.slice(start.length);
    }
    line = word;
  }
  return line ? [...lines, line] : lines;
}
