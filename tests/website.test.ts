/** Keeps the website in step with the app: its privacy page, the address to write to, and what it loads. */
import { readFileSync } from 'node:fs';

import { privacyFor } from '@/domain/app/privacy';

import app from '../app.json';

const page = (name: string) => readFileSync(`website/site/${name}`, 'utf8');
/** What someone reads on a page, without the tags. */
const words = (name: string) =>
  page(name)
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&');

it('says the same about privacy as the app does', () => {
  // If this fails, run python3 website/build.py.
  const { lookupUrl, syncUrl, reportEmail } = app.expo.extra;
  const text = words('privacy.html');
  for (const { title, lines } of privacyFor({ hasLookup: !!lookupUrl, canSync: !!syncUrl })) {
    expect(text).toContain(title);
    for (const line of lines) expect(text).toContain(line);
  }
  if (!syncUrl) expect(text).not.toContain('Sync is off');
  expect(text).toContain(reportEmail);
});

it('gives the same address on the support page', () => {
  expect(page('support.html')).toContain(`mailto:${app.expo.extra.reportEmail}`);
});

it('loads nothing from other sites', () => {
  for (const name of ['index.html', 'support.html', 'privacy.html'])
    expect(page(name)).not.toMatch(/(src|srcset)="?(https?:)?\/\/|<link[^>]+href="(https?:)?\/\//);
  expect(page('site.css')).not.toMatch(/url\(["']?(https?:)?\/\/|@import/);
  expect(page('site.js')).not.toMatch(/fetch\(|XMLHttpRequest|sendBeacon|https?:/);
});
