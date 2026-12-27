import { boxBetween, partsToPick } from '@/domain/screen-part';
import { describeSave, listOf, toSave, type Choices, type Had } from '@/domain/screen-list';
import { joinLooks, linesIn, type ScreenLine, type ScreenName } from '@/domain/screen-text';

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
