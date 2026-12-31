/** Works something out once for each key and remembers it. */

/** What a `Map` and a `WeakMap` have in common. */
type Memory<Key, Value> = {
  get(key: Key): Value | undefined;
  set(key: Key, value: Value): unknown;
};

/**
 * What `memory` has for this key. `make` is only called the first time, and what it gives is kept.
 * With a `WeakMap` it is forgotten together with its key. `make` must give something, because
 * undefined means "not known yet".
 */
export function onceFor<Key, Value>(memory: Memory<Key, Value>, key: Key, make: () => Value): Value {
  const known = memory.get(key);
  if (known !== undefined) return known;
  const made = make();
  memory.set(key, made);
  return made;
}
