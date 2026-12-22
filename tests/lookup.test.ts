import { describeFound, fillIn, parseAnswer } from '@/domain/lookup';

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
    year: null,
    releases: [{ platform: 'Sample Entertainment System', year: 1990 }],
    genre: null,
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
