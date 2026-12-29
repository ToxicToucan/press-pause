import {
  aboutOf,
  describeFound,
  describeOtherTitle,
  fillAbout,
  fillIn,
  parseAnswer,
} from '@/domain/games/lookup';

const answer = {
  results: [
    {
      id: 'igdb:1',
      title: 'Lantern Keep',
      year: 1986,
      releases: [
        { platform: 'Sample Disk System', year: 1986 },
        { platform: 'Sample Entertainment System', year: null },
      ],
      genre: 'platformer',
      cover: { small: 'https://example.com/s.jpg', large: 'https://example.com/l.jpg' },
      links: { wiki: 'https://example.com/wiki', wikipedia: null, official: null },
    },
    {
      id: 'igdb:2',
      title: 'Lantern Keep II',
      year: 'soon',
      releases: [{ platform: 'Sample Entertainment System', year: 1990 }, { year: 3 }],
      genre: 'cooking',
      cover: { small: 'http://example.com/s.jpg', large: 'javascript:x' },
      links: { wiki: 'ftp://example.com' },
    },
    { title: 'No id' },
    'nonsense',
  ],
};

it('keeps what it understands from the server and nothing unsafe', () => {
  const [first, second, ...rest] = parseAnswer(answer);
  expect(rest).toEqual([]);
  expect(first).toMatchObject({ genre: 'platformer', wiki: 'https://example.com/wiki' });
  expect(second).toEqual({
    id: 'igdb:2',
    title: 'Lantern Keep II',
    alsoCalled: null,
    region: null,
    year: null,
    releases: [{ platform: 'Sample Entertainment System', year: 1990 }],
    genre: null,
    description: null,
    developer: null,
    publisher: null,
    players: null,
    cover: null,
    wiki: null,
  });
  expect(describeFound(first)).toBe('1986 · Sample Disk System, Sample Entertainment System');
  for (const wrong of [null, [], {}, { results: 'none' }, { error: 'busy' }]) {
    expect(() => parseAnswer(wrong)).toThrow();
  }
});

it('leaves the platform to the player when there are several, and keeps a nickname', () => {
  const [first, second] = parseAnswer(answer);
  expect(fillIn(first)).toMatchObject({ title: 'Lantern Keep', platform: '', releaseYear: '1986' });
  expect(fillIn(second)).toMatchObject({ platform: 'Sample Entertainment System', releaseYear: '1990' });
  expect(fillIn(first, { title: 'Lamp game' })).toMatchObject({
    title: 'Lamp game',
    officialTitle: 'Lantern Keep',
  });
});

it('shows a title from another region, and keeps it when the player typed it', () => {
  const parse = (alsoCalled: unknown) =>
    parseAnswer({ results: [{ id: 'igdb:3', title: 'Harbor Nine', alsoCalled }] })[0];
  const typed = parse({ title: 'Port Nine II', region: 'Japan', typed: true });
  expect(describeOtherTitle(typed)).toBe('Port Nine II in Japan');
  expect(fillIn(typed)).toMatchObject({ title: 'Port Nine II', officialTitle: 'Harbor Nine' });
  expect(fillIn(typed, { title: 'Boats' })).toMatchObject({ title: 'Boats', officialTitle: 'Harbor Nine' });

  const shown = parse({ title: 'Port Nine II', region: null, typed: false });
  expect(describeOtherTitle(shown)).toBe('Also called Port Nine II');
  expect(fillIn(shown)).toMatchObject({ title: 'Harbor Nine', officialTitle: '' });

  const release = parseAnswer({
    results: [{ id: 'igdb:3@japan', title: 'Port Nine II', region: 'Japan', year: 1995 }],
  })[0];
  expect(describeFound(release)).toBe('Japan · 1995');

  // The server from before this didn't send one.
  for (const nothing of [undefined, null, 'x', { region: 'Japan' }]) {
    expect(describeOtherTitle(parse(nothing))).toBeNull();
  }
});

it('fills in what a game is about, and never over what the player wrote', () => {
  const parse = (more: object) =>
    parseAnswer({ results: [{ id: 'igdb:4', title: 'Harbor Nine', ...more }] })[0];
  const first = aboutOf(
    parse({
      description: ' Boats. ',
      developers: ['Made-up Works', 'Second Room', 3],
      publishers: ['P'.repeat(60), 'Q'.repeat(60)],
      players: '1-4',
    }),
  );
  expect(first).toEqual({
    description: 'Boats.',
    developer: 'Made-up Works, Second Room',
    publisher: 'P'.repeat(60),
    players: '1-4',
  });
  const mine = fillAbout({ description: 'My words', developer: '', publisher: '', players: '' }, first);
  expect(mine).toEqual({ ...first, description: 'My words' });
  // Another pick replaces what the first one filled in, and still not what the player wrote.
  const second = aboutOf(parse({ description: 'Trains.', developers: ['Rail Room'] }));
  expect(fillAbout(mine, second, first)).toEqual({
    description: 'My words',
    developer: 'Rail Room',
    publisher: '',
    players: '',
  });
});
