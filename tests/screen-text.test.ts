import {
  findKnown,
  isHardToRead,
  isLikeName,
  joinLooks,
  namesInParts,
  namesOnScreen,
  type ScreenKind,
  type ScreenLine,
} from '@/domain/pictures/screen-text';

/** What Apple's text recognition read in pictures of made-up menus, on a Mac with macOS 15. */
import pieces from './fixtures/screen-pieces.json';
import screens from './fixtures/screens.json';

const read = (name: keyof typeof screens, kind: ScreenKind = 'item') => {
  const names = namesOnScreen(screens[name], kind);
  return {
    names,
    likely: names
      .filter(({ isLikely }) => isLikely)
      .map(({ name: text, amount }) => (amount === null ? text : `${text} ${amount}`))
      .sort(),
    others: names.filter(({ isLikely }) => !isLikely).map(({ name: text }) => text),
  };
};

/** Lines of a screen that was photographed from straight ahead. */
const flat = (...rows: [text: string, x: number, y: number][]): ScreenLine[] =>
  rows.map(([text, x, y]) => ({
    tries: [text],
    sureness: 1,
    corners: [x, y, x + text.length * 16, y, x + text.length * 16, y + 30, x, y + 30],
  }));

const bag = [
  'Echo Herb 12',
  'Ether 4',
  'Iron Key',
  'Moon Shard 1',
  'Old Map',
  'Pale Feather',
  'Potion 3',
  'Smoke Bomb 9',
  'Tent 2',
  'Wolf Fang 21',
];

describe('names on a screen', () => {
  test('an old game on a tube TV, also from the side', () => {
    expect(read('pixel-photo').likely).toEqual(bag);
    expect(read('pixel-photo').others).toContain('Restores a little HP');
    expect(read('pixel-steep').likely).toEqual(bag);
    // It was read as "Tent 12".
    expect(read('pixel-steep').names.find(({ name }) => name === 'Tent')).toMatchObject({ isGuess: true });
  });

  test('amounts in a column of their own, and what the game says about the picked one', () => {
    const { likely, names, others } = read('modern');
    expect(likely).toEqual([
      'Bent Crown 1',
      'Cellar Key 1',
      'Copper Bell 5',
      'Lantern Oil 3',
      'Mossglass Vial 12',
      'Old Ferry Ticket 1',
      'Rope of Sighs 2',
      'Saltroot 47',
    ]);
    expect(names.find(({ name }) => name === 'Lantern Oil')?.about).toBe(
      'Burns blue near water. The ferryman buys it for more than it is worth.',
    );
    expect(others).toContain('INVENTORY');
  });

  test('gear, without the stats and buttons around it', () => {
    const { likely, names, others } = read('equip');
    expect(likely).toEqual([
      'Copper Bow 1',
      'Glass Buckler 4',
      'Heavy Mallet 2',
      'Lamp Oil Lance 1',
      'Marsh Boots',
      "Miner's Coat",
      'Pearl Pin 12',
      "Rook's Hood 1",
      'Salt Ring 1',
      'Straw Helm',
      'Tin Gauntlets',
      'Willow Staff 2',
    ]);
    expect(others).toEqual(expect.arrayContaining(['Maren', 'Attack', 'Remove All', 'Quick Save', 'Hands']));
    // The numbers beside the stats aren't amounts of anything.
    expect(names.filter(({ amount }) => amount && amount > 12)).toEqual([]);
  });

  test('a list the first two looks passed over, found in the pieces', () => {
    // Build 103 had only those two, and missed everything that was worn on the owner's iPhone.
    const found = (looks: ScreenLine[][]) =>
      namesOnScreen(joinLooks(looks), 'item')
        .filter(({ isLikely }) => isLikely)
        .map(({ name, amount }) => (amount === null ? name : `${name} ${amount}`))
        .sort();
    const bagOnly = ['Copper Bow 1', 'Glass Dagger 1', 'Heavy Mallet 1', 'Moon Sickle 1'];
    expect(found(pieces.slice(0, 2))).toEqual(bagOnly);
    const worn = ['Marsh Coat', 'Oak Buckler', 'Salt Ring', 'Silver Circlet', 'Willow Staff'];
    expect(found(pieces)).toEqual([...bagOnly, ...worn].sort());
  });

  test('an amount that could not be read stays empty instead of moving to another name', () => {
    const { names } = read('modern-photo');
    const amountOf = (wanted: string) => names.find(({ name }) => name === wanted)?.amount;
    expect(amountOf('Saltroot')).toBe(47);
    expect(amountOf('Cellar Key')).toBeNull();
    expect(amountOf('Lantern Oil')).toBeNull();
  });

  test('names on two lines', () => {
    expect(read('twolines-photo').likely).toEqual([
      'Blue Fuse',
      'Cracked Lens',
      'Film Canister',
      'Letter to the Lighthouse Keeper',
      "Marsh King's Broken Ring",
      'Moon Emblem',
      'Rusted Key of the Lower Ward',
      'Statue of the Weeping Clerk',
    ]);
  });

  test('Japanese', () => {
    const { likely, others } = read('japanese-photo');
    expect(likely).toEqual(
      ['やくそう 3', '月のかけら', 'ランタンの油 12', '銀のカギ', '古い地図', 'ふしぎな笛'].sort(),
    );
    expect(others).toEqual(['どうぐ']);
  });

  test.each(['people', 'people-photo'] as const)('names beside levels and health: %s', (name) => {
    expect(read(name, 'person').likely).toEqual([
      'Maren Vale',
      'Oskar Finch',
      'Sister Ilse',
      'The Clerk',
      'Tobin',
    ]);
  });

  test('a number stays part of a name unless the screen counts that way', () => {
    const names = (kind: ScreenKind, ...rows: string[]) =>
      namesOnScreen(flat(...rows.map((text, i): [string, number, number] => [text, 50, 60 * i])), kind).map(
        ({ name, amount }) => [name, amount],
      );
    expect(names('item', 'Key 2', 'Lamp')).toEqual([
      ['Key 2', null],
      ['Lamp', null],
    ]);
    expect(names('item', 'Key 2', 'Lamp 4', 'Rope 7')).toEqual([
      ['Key', 2],
      ['Lamp', 4],
      ['Rope', 7],
    ]);
    expect(names('place', 'Room 2', 'Cellar x3')).toEqual([
      ['Room 2', null],
      ['Cellar x3', null],
    ]);
    expect(names('item', '▶ Oil.....×3', '3x Nails', 'Coins (12)')).toEqual([
      ['Oil', 3],
      ['Nails', 3],
      ['Coins', 12],
    ]);
  });

  test('nothing to read, and too blurry to trust', () => {
    expect(namesOnScreen([], 'item')).toEqual([]);
    const blurry = flat(['Lamp', 50, 0], ['Rope', 50, 60]).map((line) => ({ ...line, sureness: 0.3 }));
    expect(isHardToRead(namesOnScreen(blurry, 'item'))).toBe(true);
    expect(isHardToRead(read('modern').names)).toBe(false);
  });
});

describe('what is worn, and the parts the player picks', () => {
  const column = (texts: string[], x = 50): ScreenLine[] =>
    texts.map((text, row) => {
      const [y, right] = [50 + row * 40, x + text.length * 12];
      return { tries: [text], sureness: 1, corners: [x, y, right, y, right, y + 24, x, y + 24] };
    });
  const likely = (lines: ScreenLine[]) =>
    namesOnScreen(lines, 'item')
      .filter(({ isLikely }) => isLikely)
      .map(({ name }) => name);

  test('things with the place where they are worn over them', () => {
    const worn = ['Equipment', 'Head (Light)', 'Straw Helm', 'Body', 'Tin Coat', 'Feet', 'Marsh Boots'];
    expect(likely(column(worn))).toEqual(['Straw Helm', 'Tin Coat', 'Marsh Boots']);
  });

  test('an E for what is worn, but not the E key', () => {
    const marked = ['[E] Iron Sword', 'Lamp Oil', 'Tin Coat (E)', 'Moon Ring'];
    expect(likely(column(marked))).toEqual(['Iron Sword', 'Lamp Oil', 'Tin Coat', 'Moon Ring']);
    expect(likely(column(['Iron Sword', 'Lamp Oil', '[E] Open']))).toEqual(['Iron Sword', 'Lamp Oil']);
  });

  test('a small picture that was read as a letter', () => {
    const lines = [...column(['Straw Helm', 'X Lamp', 'Moon Ring']), ...column(['T Tin Coat'], 24)];
    lines[3].corners = lines[3].corners.map((at, index) => (index % 2 === 0 ? at : at + 120));
    expect(likely(lines)).toEqual(['Straw Helm', 'X Lamp', 'Moon Ring', 'Tin Coat']);
  });

  test('each part is its own list, and the rest stays reachable', () => {
    const [worn, bag] = [column(['Straw Helm', 'Tin Coat']), column(['Moon Ring', 'Tin Coat', 'Salt'], 500)];
    const names = namesInParts([worn, bag.slice(0, 2)], bag.slice(2), 'item');
    expect(names.map(({ name, isLikely }) => [name, isLikely])).toEqual([
      ['Straw Helm', true],
      ['Tin Coat', true],
      ['Moon Ring', true],
      ['Salt', false],
    ]);
  });
});

describe('what the journal has already', () => {
  const known = [
    { id: '1', names: ['Iron Key'] },
    { id: '2', names: ['Oscar Finch', 'The Ferryman'] },
    { id: '3', names: ['Potion II'] },
  ];

  test('the same name, however it is written', () => {
    expect(findKnown('IRON  KEY', known)).toEqual({ is: 'same', known: known[0] });
    expect(findKnown('the ferryman', known)).toEqual({ is: 'same', known: known[1] });
  });

  test('a name that is close is asked about, and never decided', () => {
    expect(findKnown('lron Key', known)).toEqual({ is: 'like', known: known[0] });
    expect(findKnown('Oskar Finch', known)).toEqual({ is: 'like', known: known[1] });
    expect(findKnown('Rusty Lamp', known)).toEqual({ is: 'new' });
  });

  test('numbers and short names tell things apart', () => {
    expect(isLikeName('Potion II', 'Potion III')).toBe(false);
    expect(isLikeName('Key 1', 'Key 2')).toBe(false);
    expect(isLikeName('Bow', 'Box')).toBe(false);
    expect(isLikeName('銀のカギ', '金のカギ')).toBe(true);
    expect(isLikeName('火の剣', '氷の剣')).toBe(false);
  });
});
