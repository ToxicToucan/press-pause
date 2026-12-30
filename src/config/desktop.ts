/**
 * The program around the app on a PC, from `desktop/app`. Undefined on a phone and in a browser, so everything
 * that uses it has to say what happens without it.
 */

type Tauri = {
  event: { listen: <T>(name: string, heard: (event: { payload: T }) => void) => Promise<() => void> };
  core: {
    invoke: <T>(
      name: string,
      args?: object | Uint8Array,
      options?: { headers: Record<string, string> },
    ) => Promise<T>;
  };
};

const tauri = (globalThis as { __TAURI__?: Tauri }).__TAURI__;

export const desktop = tauri && {
  /** Asks the program for something. The names are those of the functions in `desktop/app/src`. */
  ask: <T>(name: string, args?: object): Promise<T> => tauri.core.invoke<T>(name, args),
  /** The same with a file, which goes over as it is. `name` is what the file is called. */
  give: <T>(ask: string, name: string, file: Uint8Array): Promise<T> =>
    tauri.core.invoke<T>(ask, file, { headers: { name: encodeURIComponent(name) } }),
  /** Hears what the program tells by itself. Returns a way to stop. */
  hear: <T>(name: string, heard: (what: T) => void): (() => void) => {
    const stop = tauri.event.listen<T>(name, ({ payload }) => heard(payload));
    return () => void stop.then((end) => end());
  },
};

export const isDesktop = desktop !== undefined;

/** What the player has in front of them, for sentences such as "on this phone". */
export const thisDevice = isDesktop ? 'PC' : 'phone';
