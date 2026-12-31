/**
 * Lets one part of the app tell others that something changed, without knowing who they are.
 *
 * Whoever wants to know calls `add` with a function and gets back what stops it. `tell` calls all of them.
 * React's `useSyncExternalStore` takes `add` as it is, and that is how a value outside of React gets onto
 * the screen everywhere in this app. `add` is an arrow function so that it can be handed on by itself.
 */
export class Listeners {
  private readonly all = new Set<() => void>();

  readonly add = (listener: () => void): (() => void) => {
    this.all.add(listener);
    return () => void this.all.delete(listener);
  };

  tell(): void {
    this.all.forEach((listener) => listener());
  }
}
