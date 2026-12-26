/** Long work that stops for breath: each `yield` is a place where something else may go first. */
export type Steps<T> = Generator<void, T, void>;

/** Does it all at once. */
export function allSteps<T>(work: Steps<T>): T {
  for (;;) {
    const { done, value } = work.next();
    if (done) return value;
  }
}

/**
 * Milliseconds without a break. Short enough that Cancel feels quick. A break lasts until the next frame,
 * so many short steps would mostly be waiting.
 */
const longest = 40;

/** Does it bit by bit. Null when `isStopped` says that nobody waits for it any more. */
export async function inSteps<T>(work: Steps<T>, isStopped: () => boolean): Promise<T | null> {
  for (;;) {
    const until = Date.now() + longest;
    while (Date.now() < until) {
      const { done, value } = work.next();
      if (done) return value;
    }
    await new Promise((next) => setTimeout(next, 0));
    if (isStopped()) return null;
  }
}
