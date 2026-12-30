/** The tour's steps, in order. Each one is a line or two on the page it talks about. */
export const tourSteps = [
  'library',
  'write',
  'people',
  'places',
  'play',
  'pause',
  'done',
  'hold',
  'end',
] as const;
export type TourStep = (typeof tourSteps)[number];

export const tourWords: Record<TourStep, string> = {
  library:
    'Your games live here. + Game adds one, and a title is all it needs. Lantern Hollow is made up, so try anything on it.',
  write: 'Notes is a blank page for each game. If you only want a backlog with notes, this is all you need.',
  people: 'Characters keeps who you meet. The board shows how they’re connected, even if it’s only a theory.',
  places: 'Maps keeps where things are. Draw one or use any picture, and hold a spot to pin what you found.',
  play: 'Start session starts the clock. Recap says where you left off, and Goals what you wanted to do. Try it, or skip this part.',
  pause: 'The clock is on. Tap it when you take a break, and it keeps your time.',
  done: 'I’m done ends it for today. It asks if you want to write anything. No notes is a fine answer.',
  hold: 'Hold the top of a box and it grows. Drag it to move it, or keep holding for its menu. Try it on the outlined one.',
  end: 'That’s it. What you need less often is under More, at the end of the page. You can delete this made-up game now, or keep it to try things on.',
};

/** The game page tab each step talks about. */
export const tourTabs: Partial<Record<TourStep, string>> = {
  write: 'notes',
  people: 'person',
  places: 'place',
  play: 'journal',
  pause: 'journal',
  done: 'journal',
  hold: 'journal',
};

/** The playing part can be skipped, since not everyone wants a clock. */
export function nextStep(step: TourStep): TourStep {
  if (step === 'play') return 'hold';
  return tourSteps[Math.min(tourSteps.indexOf(step) + 1, tourSteps.length - 1)];
}

/** Moves on by itself when the player does what a step is about. */
export function stepAfterSession(step: TourStep, session: 'none' | 'on' | 'paused'): TourStep {
  if (step === 'play' && session !== 'none') return session === 'on' ? 'pause' : 'done';
  if (step === 'pause' && session === 'paused') return 'done';
  // Ended from here or from another page.
  if ((step === 'pause' || step === 'done') && session === 'none') return 'hold';
  return step;
}

/** "2 of 8", counted from the step the tour began with. The goodbye has no number. */
export function describeStep(step: TourStep, first: TourStep = 'library') {
  if (step === 'end') return undefined;
  const steps = tourSteps.slice(tourSteps.indexOf(first), -1);
  return `${steps.indexOf(step) + 1} of ${steps.length}`;
}
