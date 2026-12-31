/** How the sync is doing, in words. */

import type { SyncProblem } from './remote';

type State =
  | { is: 'off' }
  | { is: 'working' }
  | { is: 'on'; at: string | null; isHeld: boolean; pictures: number }
  | { is: 'replaced' }
  | { is: 'stopped'; problem: SyncProblem | 'unknown'; at: string | null };

const problems: Record<SyncProblem | 'unknown', string> = {
  offline: "The sync can't be reached right now. It tries again by itself.",
  noAccess:
    'The synced journal is gone. It was deleted, maybe on another device. Turn sync off here, then start it again or type a new code.',
  full: 'There is no room left for more in the synced journal. Delete photos you no longer need.',
  later: 'That was a lot for one day. The rest follows tomorrow by itself.',
  oldApp: 'Another device has a newer version of the app. Update it here to go on.',
  unknown: 'Something went wrong with the sync. It tries again by itself. If this stays, report a problem.',
};

const safe = 'Everything you write is safe on this device.';

/** What the Sync page says about how it stands, in a sentence or two. */
export function saySync(
  state: State,
  sayTime: (at: string) => string,
): { text: string; isProblem?: boolean } {
  if (state.is === 'off' || state.is === 'working') return { text: 'Syncing…' };
  if (state.is === 'replaced') return { text: 'Waiting for you to choose.' };
  if (state.is === 'stopped') {
    return {
      text: [problems[state.problem], safe, state.at && `Last synced ${sayTime(state.at)}.`]
        .filter(Boolean)
        .join(' '),
      // Being offline is nothing to worry about.
      isProblem: state.problem !== 'offline',
    };
  }
  const { at, isHeld, pictures } = state;
  return {
    text: [
      isHeld
        ? 'Something new is waiting until you finish what you are writing.'
        : at
          ? `Up to date, ${sayTime(at)}.`
          : 'Up to date.',
      pictures > 0 &&
        (pictures === 1 ? '1 picture is still coming.' : `${pictures} pictures are still coming.`),
    ]
      .filter(Boolean)
      .join(' '),
  };
}

/** What went wrong with a button. Nothing has changed then. */
export function sayWhyNot(problem: SyncProblem | 'unknown', action: 'start' | 'join' | 'other'): string {
  if (problem === 'noAccess' && action === 'start') return "That isn't the invite word.";
  if (problem === 'noAccess' && action === 'join') {
    return 'No synced journal has this code. Check that it is the one your other device shows now.';
  }
  if (problem === 'offline') return "The sync can't be reached. Check your internet and try again.";
  if (problem === 'unknown') return "That didn't work. Your journal hasn't changed. Try again.";
  return problems[problem];
}
