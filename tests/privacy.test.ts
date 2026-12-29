import { readFileSync } from 'node:fs';

import credits from '@/assets/credits.json';
import { onAndroid, privacy, privacyFor } from '@/domain/app/privacy';

import app from '../app.json';
import { dependencies } from '../package.json';

it('says the same about privacy in the app and on the web', () => {
  const page = readFileSync('docs/PRIVACY.md', 'utf8');
  for (const { title, lines } of privacy) {
    expect(page).toContain(`## ${title}\n`);
    for (const line of lines) expect(page).toContain(`- ${line}\n`);
  }
});

it('says what is different on Android, in the app and on the web', () => {
  const page = readFileSync('docs/PRIVACY.md', 'utf8').split('## On Android')[1];
  const all = privacy.flatMap(({ lines }) => lines);
  for (const [start, line] of Object.entries(onAndroid)) {
    expect(all.filter((one) => one.startsWith(start))).toHaveLength(1);
    if (line) expect(page).toContain(`- ${line}\n`);
  }
  const shown = privacyFor({ hasLookup: true, canSync: true, isAndroid: true }).flatMap(({ lines }) => lines);
  expect(shown.join()).not.toMatch(/iPhone|Apple|iCloud|Face ID|Island/);
});

it('leaves only the lookup or the sync out of the privacy page of a build without it', () => {
  const lines = (parts: typeof privacy) => parts.flatMap((part) => part.lines);
  const all = { hasLookup: true, canSync: true };
  for (const [without, word] of [
    [{ hasLookup: false }, /Look it up|IGDB/],
    [{ canSync: false }, /\bsync/i],
  ] as const) {
    const left = lines(privacyFor({ ...all, ...without }));
    const gone = lines(privacy).filter((line) => !left.includes(line));
    expect(gone).toHaveLength(1);
    expect(gone[0]).toMatch(word);
    expect(left.join()).not.toMatch(word);
  }
  expect(privacyFor(all)).toBe(privacy);
});

it('names one address for questions and problem reports everywhere', () => {
  const address = app.expo.extra.reportEmail;
  expect(address).toMatch(/^[^@\s]+@[^@\s]+\.[a-z]+$/);
  for (const page of ['docs/PRIVACY.md', 'docs/APP-STORE.md'])
    expect(readFileSync(page, 'utf8')).toContain(address);
});

it('gives credit for every package, with its license', () => {
  const names = credits.groups.flatMap(({ items }) => items.map(({ name }) => name));
  // Run scripts/credits.py after adding a package.
  for (const name of Object.keys(dependencies)) expect(names).toContain(name);
  const without = credits.groups.flatMap(({ items }) => items.filter((item) => !('text' in item)));
  expect(without.map(({ name }) => name)).toEqual(['SQLite']);
});

it('fits the names in the App Store, which allows 30 letters', () => {
  const store = readFileSync('docs/APP-STORE.md', 'utf8');
  const part = (name: string) =>
    new RegExp(`## ${name}[^\\n]*\\n\\n\`\`\`\\n([\\s\\S]*?)\\n\`\`\``).exec(store)![1];
  expect(part('Name').length).toBeLessThanOrEqual(30);
  expect(part('Name')).toContain(app.expo.name);
  expect(part('Subtitle').length).toBeLessThanOrEqual(30);
  expect(part('Promotional text').length).toBeLessThanOrEqual(170);
  expect(part('Keywords').length).toBeLessThanOrEqual(100);
  expect(part('Description').length).toBeLessThanOrEqual(4000);
});
