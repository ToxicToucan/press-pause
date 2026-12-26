import { createDraftKeeper } from '@/state/drafts';
import type { DraftRepository } from '@/storage/drafts';

/** Drafts that can refuse to be saved, as on a full phone. */
function setUp() {
  const saved = new Map<string, unknown>();
  const phone = { isFull: false, writes: [] as unknown[], hold: null as Promise<void> | null };
  const step = async (work: () => void) => {
    await phone.hold;
    if (phone.isFull) throw new Error('disk full');
    work();
  };
  const drafts: DraftRepository = {
    get: async <T>(key: string) => {
      await step(() => undefined);
      return (saved.get(key) ?? null) as T | null;
    },
    set: (key, value) => step(() => (phone.writes.push(value), saved.set(key, value))),
    clear: (key) => step(() => saved.delete(key)),
  };
  return { keeper: createDraftKeeper(drafts), saved, phone };
}
const read = (keeper: ReturnType<typeof createDraftKeeper>, key: string) =>
  keeper.get(key, new AbortController().signal);

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it('says when text isn’t saved, keeps the newest, and saves it once there is room', async () => {
  const { keeper, saved, phone } = setUp();
  const heard = jest.fn();
  keeper.subscribe(heard);
  await keeper.keep('note', 'Th');
  expect([saved.get('note'), keeper.isFailing()]).toEqual(['Th', false]);

  phone.isFull = true;
  // The second one arrives while the first is still on its way.
  const first = keeper.keep('note', 'The la');
  await Promise.all([first, keeper.keep('note', 'The lamp')]);
  expect(keeper.isFailing()).toBe(true);
  expect(heard).toHaveBeenCalled();
  expect(saved.get('note')).toBe('Th');
  // The page can be closed and opened again.
  expect(await read(keeper, 'note')).toBe('The lamp');
  await expect(keeper.settle()).rejects.toThrow('not saved');

  await jest.advanceTimersByTimeAsync(2_000);
  expect(keeper.isFailing()).toBe(true);
  phone.isFull = false;
  await jest.advanceTimersByTimeAsync(4_000);
  expect([saved.get('note'), keeper.isFailing()]).toEqual(['The lamp', false]);
  await keeper.settle();
});

it('tries again at once when asked, and with the next letter', async () => {
  const { keeper, saved, phone } = setUp();
  phone.isFull = true;
  await keeper.keep('a', 'one');
  phone.isFull = false;
  await keeper.retry();
  expect([saved.get('a'), keeper.isFailing()]).toEqual(['one', false]);
  phone.isFull = true;
  await keeper.keep('a', 'two');
  phone.isFull = false;
  await keeper.keep('a', 'three');
  expect([saved.get('a'), keeper.isFailing()]).toEqual(['three', false]);
});

it('doesn’t take a draft that can’t be read for an empty page', async () => {
  const { keeper, saved, phone } = setUp();
  saved.set('note', 'Half a thou');
  phone.isFull = true;
  const loaded = jest.fn();
  void read(keeper, 'note').then(loaded);
  await jest.advanceTimersByTimeAsync(0);
  expect(keeper.isFailing()).toBe(true);
  expect(loaded).not.toHaveBeenCalled();
  phone.isFull = false;
  await keeper.retry();
  await jest.advanceTimersByTimeAsync(0);
  expect(loaded).toHaveBeenCalledWith('Half a thou');
  expect(keeper.isFailing()).toBe(false);
});

it('never brings back a draft that couldn’t be cleared, and doesn’t alarm the player about it', async () => {
  const { keeper, saved, phone } = setUp();
  await keeper.keep('note', 'Old words');
  phone.isFull = true;
  await keeper.clear('note');
  expect(keeper.isFailing()).toBe(false);
  expect(await read(keeper, 'note')).toBeNull();
  phone.isFull = false;
  await jest.advanceTimersByTimeAsync(2_000);
  expect(saved.has('note')).toBe(false);
});

it('writes nothing between a save and the end of its draft', async () => {
  const { keeper, saved, phone } = setUp();
  let go = () => {};
  phone.hold = new Promise((resolve) => (go = resolve));
  void keeper.keep('stop', 'Found');
  void keeper.keep('stop', 'Found a door');
  const work = jest.fn(async () => {
    // What was typed is all there by the time the save begins.
    expect(saved.get('stop')).toBe('Found a door');
    void keeper.keep('stop', 'Found a door!');
    saved.delete('stop');
  });
  const saving = keeper.save('stop', work);
  phone.hold = null;
  go();
  await saving;
  await jest.advanceTimersByTimeAsync(60_000);
  expect(work).toHaveBeenCalledTimes(1);
  expect(saved.has('stop')).toBe(false);

  // A save that fails loses nothing.
  await keeper.keep('stop', 'Second');
  await expect(
    keeper.save('stop', async () => {
      void keeper.keep('stop', 'Second try');
      throw new Error('disk full');
    }),
  ).rejects.toThrow('full');
  await jest.advanceTimersByTimeAsync(0);
  expect(saved.get('stop')).toBe('Second try');
});

it('forgets what belongs to a journal that was replaced', async () => {
  const { keeper, saved, phone } = setUp();
  phone.isFull = true;
  await keeper.keep('note', 'Of the old journal');
  phone.isFull = false;
  const edition = keeper.edition();
  keeper.startOver();
  expect(keeper.edition()).not.toBe(edition);
  await jest.advanceTimersByTimeAsync(60_000);
  expect(saved.has('note')).toBe(false);
  expect(keeper.isFailing()).toBe(false);
});
