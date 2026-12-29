/** Keeps the code sorted the way docs/CODE.md explains it. */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

const root = join(__dirname, '../src');
const files = readdirSync(root, { recursive: true, encoding: 'utf8' })
  .map((name) => name.replaceAll('\\', '/'))
  .filter((name) => /\.tsx?$/.test(name));

/** The file an import means, from the top of src. Null for a package. */
function find(from: string, to: string): string | null {
  const path = to.startsWith('@/') ? join(root, to.slice(2)) : join(root, dirname(from), to);
  if (!to.startsWith('@/') && !to.startsWith('.')) return null;
  const found = ['.ts', '.tsx', '/index.ts', '/index.tsx', '']
    .map((end) => path + end)
    .find((one) => existsSync(one) && statSync(one).isFile());
  return found ? relative(root, found).replaceAll('\\', '/') : null;
}

/** What each file needs while the app runs. Types are gone by then. */
const uses = new Map(
  files.map((name) => {
    const text = readFileSync(join(root, name), 'utf8');
    const imports = [...text.matchAll(/^(?:import|export) (?!type )(?:[^;]*? from )?'([^']+)';/gm)];
    return [name, imports.flatMap(([, to]) => find(name, to) ?? [])];
  }),
);

/** From the inside out. A file may only use its own layer and the ones before it. */
const layers = ['config', 'domain', 'theme', 'storage', 'state', 'components', 'app'];
const layerOf = (name: string) => layers.indexOf(name.split('/')[0]);

/** Each has a reason. Think twice before adding one. */
const exceptions = [
  // Both only work out colors or shapes, and need nothing from a screen.
  'domain/app/glance.ts uses theme/cover-colors.ts',
  'state/glance.ts uses components/pictures/widget-art.ts',
];

it('lets rules know nothing of the journal, and the journal nothing of the screens', () => {
  const wrong = [...uses].flatMap(([name, others]) =>
    others.filter((other) => layerOf(other) > layerOf(name)).map((other) => `${name} uses ${other}`),
  );
  expect(wrong.sort()).toEqual(exceptions);
});

it('has no files that need each other in a circle, but for two that are drawn inside each other', () => {
  const circles = new Set<string>();
  const done = new Set<string>();
  const walk = (name: string, path: string[]) => {
    const at = path.indexOf(name);
    if (at >= 0) {
      circles.add(path.slice(at).sort().join(' '));
      return;
    }
    if (done.has(name)) return;
    for (const other of uses.get(name) ?? []) walk(other, [...path, name]);
    done.add(name);
  };
  for (const name of files) walk(name, []);
  expect([...circles].sort()).toEqual([
    // A window has a menu, and a menu is a window.
    'components/page/panel.tsx components/ui/menu.tsx',
    // A large text box opens over the page, and the row over its words has a small box to find a game in.
    'components/writing/field.tsx components/writing/writing-row.tsx components/writing/writing-sheet.tsx',
  ]);
});
