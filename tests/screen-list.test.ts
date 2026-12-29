import {
  boxBetween,
  dragged,
  grabAt,
  lyingIn,
  partsToPick,
  wholePicture,
  zoomed,
} from '@/domain/pictures/screen-part';
import { describeSave, listOf, toSave, type Choices, type Had } from '@/domain/pictures/screen-list';
import { joinLooks, linesIn, type ScreenLine, type ScreenName } from '@/domain/pictures/screen-text';

const read = (name: string, rest: Partial<ScreenName> = {}): ScreenName => ({
  name,
  amount: null,
  isGuess: false,
  isBlurry: false,
  about: null,
  isLikely: true,
  ...rest,
});

const had: Had[] = [
  { id: 'potion', names: ['Potion'], amount: 5 },
  { id: 'key', names: ['Iron Key'], amount: null },
  { id: 'shards', names: ['Moon Shards'], amount: null },
];
const names = [
  read('Potion', { amount: 3 }),
  read('iron key'),
  read('Moon Shard', { amount: 1 }),
  read('Ether', { amount: 4 }),
  read('Old Map', { isBlurry: true }),
  read('Status', { isLikely: false }),
];
const save = (choices: Choices = {}, list = names) => toSave(listOf(list, had, choices));

describe('the list to check', () => {
  test('says what is new, what is there already and what only the player can tell', () => {
    const { ask, fresh, known, others } = listOf(names, had, {});
    expect(ask.map(({ name, had: twin }) => [name, twin?.id])).toEqual([['Moon Shard', 'shards']]);
    expect(fresh.map(({ name, hint }) => [name, hint])).toEqual([
      ['Ether', null],
      ['Old Map', 'Check the spelling'],
    ]);
    expect(known.map(({ name, change, isTicked }) => [name, change, isTicked])).toEqual([
      ['Potion', 3, true],
      ['iron key', null, false],
    ]);
    expect(others.map(({ name }) => name)).toEqual(['Status']);
  });

  test('leaves a question without an answer out, and says so', () => {
    expect(save()).toEqual({
      names: [
        { name: 'Ether', amount: 4, about: null },
        { name: 'Old Map', amount: null, about: null },
      ],
      amounts: [{ id: 'potion', amount: 3 }],
      waiting: 1,
    });
    expect(describeSave(save())).toBe('Add 2, change 1');
  });

  test('does what the player answered', () => {
    expect(save({ 'Moon Shard': { answer: 'same' } })).toMatchObject({
      amounts: [
        { id: 'potion', amount: 3 },
        { id: 'shards', amount: 1 },
      ],
      waiting: 0,
    });
    expect(save({ 'Moon Shard': { answer: 'new' } }).names).toContainEqual({
      name: 'Moon Shard',
      amount: 1,
      about: null,
    });
  });

  test('takes ticks, new names and words from the end of the list', () => {
    const changed = save({
      Potion: { ticked: false },
      Ether: { ticked: false },
      'Old Map': { name: 'Torn Map', amount: 2, ticked: true },
      Status: { ticked: true },
    });
    expect(changed.names.map(({ name, amount }) => [name, amount])).toEqual([
      ['Torn Map', 2],
      ['Status', null],
    ]);
    expect(changed.amounts).toEqual([]);
    expect(describeSave(save({}, []))).toBeNull();
    expect(describeSave({ names: [], amounts: [{ id: 'potion', amount: 1 }] })).toBe('Change 1');
  });

  test('adds a name once when two are changed to the same', () => {
    expect(save({ Ether: { name: 'old map' }, 'Old Map': { amount: 7 } }).names).toEqual([
      { name: 'old map', amount: 4, about: null },
    ]);
  });

  test('never changes an amount from a guess by itself', () => {
    const guess = [read('Potion', { amount: 1, isGuess: true })];
    expect(listOf(guess, had, {}).known[0]).toMatchObject({ isTicked: false, hint: 'Check the amount' });
    expect(save({ Potion: { ticked: true } }, guess).amounts).toEqual([{ id: 'potion', amount: 1 }]);
  });
});

const line = (text: string, x: number, y: number, sureness = 1): ScreenLine => ({
  tries: [text],
  sureness,
  corners: [x, y, x + 100, y, x + 100, y + 20, x, y + 20],
});
const texts = (lines: ScreenLine[]) => lines.map(({ tries }) => tries[0]);

describe('a second look and a part', () => {
  test('adds what the first look missed and keeps the surer one', () => {
    const first = [line('Potlon', 0, 0, 0.3), line('Ether', 0, 40)];
    const second = [line('Potion', 2, 1), line('Ethcr', 1, 41, 0.5), line('3', 200, 0)];
    expect(texts(joinLooks([first, second]))).toEqual(['Potion', 'Ether', '3']);
    expect(joinLooks([])).toEqual([]);
  });

  test('keeps only what is in the box', () => {
    const lines = [line('In', 10, 10), line('Half', 160, 10), line('Out', 300, 10)];
    expect(texts(linesIn(lines, { x: 0, y: 0, width: 220, height: 40 }))).toEqual(['In', 'Half']);
  });

  test('turns a finger’s box into pixels of the picture, from any corner', () => {
    const [shown, picture] = [
      { width: 300, height: 200 },
      { width: 3000, height: 2000 },
    ];
    const box = { x: 1000, y: 500, width: 2000, height: 1000 };
    expect(boxBetween({ x: 100, y: 50 }, { x: 340, y: 150 }, shown, picture)).toEqual(box);
    expect(boxBetween({ x: 340, y: 150 }, { x: 100, y: 50 }, shown, picture)).toEqual(box);
    expect(boxBetween({ x: 100, y: 50 }, { x: 105, y: 150 }, shown, picture)).toBeNull();
    expect(partsToPick.right.of(picture)).toEqual({ x: 1500, y: 0, width: 1500, height: 2000 });
  });
});

describe('boxes on the picture', () => {
  const [room, picture] = [
    { width: 528, height: 278 },
    { width: 1000, height: 500 },
  ];
  const lying = lyingIn(room, picture, wholePicture(picture));
  const box = { x: 200, y: 100, width: 400, height: 200 };
  const pull = (from: [number, number], to: [number, number]) => {
    const [a, b] = [from, to].map(([x, y]) => ({ x, y }));
    return dragged(grabAt(a, [box], lying), a, b, [box], lying, picture)[0];
  };

  test('a finger takes the corner, the X, the box or nothing', () => {
    expect(lying).toEqual({ scale: 0.5, left: 14, top: 14 });
    expect(grabAt({ x: 110, y: 60 }, [box], lying)).toMatchObject({ is: 'corner', atRight: false });
    expect(grabAt({ x: 320, y: 58 }, [box], lying)).toEqual({ is: 'remove', index: 0 });
    expect(grabAt({ x: 200, y: 110 }, [box, box], lying)).toEqual({ is: 'box', index: 1 });
    expect(grabAt({ x: 400, y: 250 }, [box], lying)).toEqual({ is: 'new' });
    // A box as thin as one line can still be moved by its middle.
    const thin = { ...box, height: 40 };
    expect(grabAt({ x: 200, y: 74 }, [thin], lying)).toEqual({ is: 'box', index: 0 });
  });

  test('a box stays on the picture and a corner leaves the one across from it', () => {
    expect(pull([200, 110], [0, 0])).toEqual({ ...box, x: 0, y: 0 });
    expect(pull([200, 110], [900, 900])).toEqual({ ...box, x: 600, y: 300 });
    expect(pull([314, 164], [364, 189])).toEqual({ ...box, width: 500, height: 250 });
    expect(pull([114, 64], [64, 39])).toEqual({ x: 100, y: 50, width: 500, height: 250 });
    // Too small to be a box, so it stays as it was.
    expect(pull([314, 164], [116, 66])).toEqual(box);
  });

  test('two fingers keep what is between them, and the picture never leaves its room', () => {
    const from = { x: 114, y: 114, apart: 100 };
    const look = zoomed(room, picture, wholePicture(picture), from, { ...from, apart: 300 });
    const near = lyingIn(room, picture, look);
    expect(near.scale).toBe(1.5);
    expect((114 - near.left) / near.scale).toBeCloseTo(200);
    expect((114 - near.top) / near.scale).toBeCloseTo(200);
    const far = zoomed(room, picture, look, from, { x: 9000, y: 9000, apart: 100 });
    expect(lyingIn(room, picture, far)).toMatchObject({ left: 0, top: 0 });
    expect(zoomed(room, picture, look, from, { ...from, apart: 1 }).zoom).toBe(1);
  });
});
