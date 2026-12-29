import { readFileSync } from 'node:fs';

/** `tools/tracker.html` shows nothing at all when one of these is wrong. */
it('has a brief the tracker can read', () => {
  const lines = readFileSync('docs/BRIEF.md', 'utf8').split('\n');
  const known = new Set<string>();
  const wrong: string[] = [];
  lines.forEach((line, index) => {
    const id = /^- \[.\] \*\*(M\d+-\d+) · /.exec(line)?.[1];
    if (!id) return;
    if (known.has(id)) wrong.push(`${id} is there twice`);
    ['Needs', 'Build', 'Verify', 'Evidence'].forEach((label, place) => {
      if (!lines[index + place + 1]?.startsWith(`  - **${label}** — `)) wrong.push(`${id} has no ${label}`);
    });
    for (const need of lines[index + 1].match(/M\d+-\d+/g) ?? []) {
      if (!known.has(need)) wrong.push(`${id} needs ${need}, which isn't above it`);
    }
    known.add(id);
  });
  expect(known.size).toBeGreaterThan(60);
  expect(wrong).toEqual([]);
});

it('has a tracker whose script still has everything after the copy of the brief', () => {
  const page = readFileSync('tools/tracker.html', 'utf8');
  const seed = page.split('\n').find((line) => line.startsWith('const seed='));
  // Replacing the whole line instead of only the text leaves an empty page.
  expect(seed).toMatch(/", \$=s=>document\.querySelector\(s\), states=\{.+\};$/);
});
