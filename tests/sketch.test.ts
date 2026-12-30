import { blankEntry } from '@/domain/journal/entry';
import { neatLine, straightLine } from '@/domain/sketch/neat';
import {
  addPoint,
  emptySketch,
  finishLine,
  inkArea,
  readPenCase,
  readSketch,
  rubOut,
  usualPenCase,
  writeSketch,
  type Sketch,
  type Stroke,
} from '@/domain/sketch/sketch';
import { toSvg } from '@/domain/sketch/svg';
import { moveSheet, normalView, previewOf, toSheet, wholeSheet } from '@/domain/sketch/view';
import { openJournal } from '@/storage/journal';
import { themes } from '@/theme';
import { contrast } from '@/theme/cover-colors';
import { inksOn, printColors } from '@/theme/sketch-ink';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const line = (...points: number[]): Stroke => ({ ink: 'text', width: 4, points });
const sheetWith = (...strokes: Stroke[]): Sketch => ({ paper: 'dots', strokes });
const ring = (x: number, y: number, r: number, wobble = 0) =>
  Array.from({ length: 30 }, (_, i) => {
    const angle = (i / 29) * Math.PI * 2;
    const far = r + Math.sin(i * 5) * wobble;
    return [x + Math.cos(angle) * far, y + Math.sin(angle) * far];
  }).flat();

describe('a drawing', () => {
  it('leaves out points nobody would see', () => {
    expect(addPoint([10, 10], 10.5, 10, 1)).toEqual([10, 10]);
    // Close up the same step is a real one.
    expect(addPoint([10, 10], 10.5, 10, 6)).toEqual([10, 10, 10.5, 10]);
    expect(finishLine([0, 0, 10, 0.1, 20, 0, 30, 0], 1)).toEqual([0, 0, 30, 0]);
  });

  it('rubs out only what is under the finger', () => {
    const before = sheetWith(line(0, 0, 100, 0), line(0, 50, 100, 50));
    const after = rubOut(before, 50, 0, 10);
    expect(after.strokes).toHaveLength(3);
    expect(Math.max(...after.strokes[0].points)).toBeLessThan(40);
    expect(after.strokes[2]).toBe(before.strokes[1]);
    expect(rubOut(before, 50, 25, 10)).toBe(before);
  });

  it('makes a line neat only when it was meant to be', () => {
    expect(neatLine([0, 0, 50, 2, 100, -1, 200, 3])).toEqual([0, 0, 200, 0]);
    const round = neatLine(ring(100, 100, 50, 3))!;
    for (let i = 0; i < round.length; i += 2)
      expect(Math.hypot(round[i] - 100, round[i + 1] - 100)).toBeCloseTo(50, -1);
    const square = [0, 0, 50, 2, 100, 0, 98, 50, 100, 100, 50, 98, 0, 100, 2, 50, 0, 3];
    expect(new Set(neatLine(square))).toEqual(new Set([0, 100]));
    expect(neatLine([0, 0, 40, 60, 80, 0, 120, 60])).toBeNull();
    expect(neatLine([0, 0, 5, 5])).toBeNull();
    // The Line tool uses the same rule for what is nearly level or upright.
    expect(straightLine(0, 0, 100, 5)).toEqual([0, 0, 100, 0]);
    expect(straightLine(0, 0, 4, -100)).toEqual([0, 0, 0, -100]);
    expect(straightLine(0, 0, 100, 30)).toEqual([0, 0, 100, 30]);
  });

  it('is saved whole, and opens whatever was saved', () => {
    const sketch = sheetWith(line(1, 2, 3, 4), { ...line(-5, 6), marker: true });
    expect(readSketch(writeSketch(sketch))).toEqual(sketch);
    expect(readSketch('not json')).toEqual(emptySketch);
    expect(
      readSketch(
        JSON.stringify({ paper: 'gold', strokes: [line(1), null, { ...line(1, 2), ink: 'silver' }] }),
      ),
    ).toEqual(sheetWith(line(1, 2)));
    const many = Array.from({ length: 400_000 }, (_, i) => i);
    expect(() => writeSketch(sheetWith(line(...many.slice(0, 100)), { ...line(), points: many }))).toThrow(
      'This drawing is full',
    );
  });

  it('moves under two fingers without letting go of what is between them', () => {
    const from = { x: 100, y: 50 };
    const to = { x: 140, y: 90 };
    const held = toSheet(normalView, from);
    const view = moveSheet(normalView, from, to, 2);
    expect(view.zoom).toBe(2);
    expect(toSheet(view, to)).toEqual(held);
    expect(moveSheet(normalView, from, to, 100).zoom).toBe(6);
  });

  it('shows all of it in the middle', () => {
    const area = inkArea(sheetWith(line(1000, 1000, 1200, 1100)))!;
    const view = wholeSheet(area, { width: 100, height: 100 }, 10);
    const { x, y } = toSheet(view, { x: 50, y: 50 });
    expect([Math.round(x), Math.round(y)]).toEqual([1100, 1050]);
    expect(area.width * view.zoom).toBeCloseTo(80);
    expect(wholeSheet(null, { width: 100, height: 100 }, 10)).toEqual(normalView);
  });

  it('is small in a list, also a page full of writing', () => {
    const signs = Array.from({ length: 1500 }, (_, i) =>
      line(...ring((i % 40) * 20, Math.floor(i / 40) * 30, 6).map((n) => Math.round(n * 10) / 10)),
    );
    const small = writeSketch(previewOf(sheetWith(...signs, line(0, 0, 800, 1100))));
    expect(small.length).toBeLessThan(25_000);
    expect(small).toContain('1100');
    expect(previewOf(emptySketch)).toBe(emptySketch);
  });

  it('is a picture of its own size in a file', () => {
    const svg = toSvg(sheetWith(line(0, 0, 100, 50), { ...line(0, 20, 100, 20), marker: true }), printColors);
    expect(svg).toContain('viewBox="-18 -18 136 86"');
    // The marker lies under the pen.
    expect(svg.indexOf('stroke-opacity')).toBeLessThan(svg.indexOf('100 50'));
    expect(toSvg(emptySketch, printColors)).toContain('width="32"');
  });

  it('remembers the pen, and falls back to the usual one', () => {
    const own = { ...usualPenCase, pen: { tool: 'marker', ink: 'red', width: 'thick' }, hasPencil: true };
    expect(readPenCase(JSON.stringify(own))).toEqual(own);
    expect(readPenCase(null)).toEqual(usualPenCase);
    expect(readPenCase('{"pen":{"tool":"erase","ink":"pink"},"paper":3}')).toEqual(usualPenCase);
  });

  it('can be seen on the paper of every theme', () => {
    for (const [name, { colors }] of Object.entries(themes)) {
      for (const [ink, color] of Object.entries(inksOn(colors)))
        expect([name, ink, contrast(color, colors.box) >= 3]).toEqual([name, ink, true]);
    }
  });
});

describe('in the journal', () => {
  const path = useTemporaryJournalPath();
  const open = () => openJournal(openNodeDriver(path()), fakeTools());
  const start = async () => {
    const journal = await open();
    const { id: gameId } = await journal.games.add({ title: 'Tidewatch' });
    return { journal, gameId, entries: () => journal.entries.list(gameId) };
  };
  const done = { name: '', isNew: true, isOwnNote: true };

  it('makes a note of a new drawing, and names it later', async () => {
    const { journal, gameId, entries } = await start();
    const { id, entryId } = await journal.sketches.start(
      { gameId, entryId: null },
      sheetWith(line(0, 0, 9, 9)),
    );
    await journal.sketches.draw(id, sheetWith(line(0, 0, 9, 9), line(5, 5, 50, 50)));
    await journal.sketches.finish(id, done);
    expect((await entries()).map(({ text, kind }) => [text, kind])).toEqual([['Drawing', 'note']]);
    await journal.sketches.finish(id, { ...done, isNew: false, name: ' Mill door ' });
    expect(await journal.entries.find(entryId)).toMatchObject({
      text: 'Mill door',
      originalText: 'Mill door',
    });
    // Only the first name. From then on it is a note like any other.
    await journal.sketches.finish(id, { ...done, isNew: false, name: 'Other' });
    expect((await entries())[0].text).toBe('Mill door');
    expect((await journal.sketches.find(id))!.sketch.strokes).toHaveLength(2);
    expect((await journal.sketches.list(gameId))[0]).toMatchObject({ id, entryId });
  });

  it('keeps a name that is half typed when the player leaves the app', async () => {
    const { journal, gameId, entries } = await start();
    const { id } = await journal.sketches.start({ gameId, entryId: null }, sheetWith(line(0, 0, 9, 9)));
    expect(await journal.sketches.name(id, 'Drawing', '  ')).toBe('Drawing');
    const was = await journal.sketches.name(id, 'Drawing', 'Mill d');
    expect((await entries())[0].text).toBe('Mill d');
    await journal.sketches.finish(id, { ...done, name: 'Mill door', was });
    expect((await entries())[0]).toMatchObject({ text: 'Mill door', originalText: 'Mill door' });
  });

  it('leaves nothing behind when all of a new one was rubbed out', async () => {
    const { journal, gameId, entries } = await start();
    const { id } = await journal.sketches.start({ gameId, entryId: null }, sheetWith(line(0, 0, 9, 9)));
    await journal.sketches.draw(id, emptySketch);
    await journal.sketches.finish(id, done);
    expect(await entries()).toEqual([]);
    expect(await journal.trash.list()).toEqual([]);
    // A note that was there stays, and so does an old drawing.
    const note = await journal.entries.add({ ...blankEntry, gameId, kind: 'note', text: 'Pipes' });
    const other = await journal.sketches.start({ gameId, entryId: note.id }, sheetWith(line(0, 0, 9, 9)));
    await journal.sketches.draw(other.id, emptySketch);
    await journal.sketches.finish(other.id, { ...done, isNew: false, isOwnNote: false });
    expect(await journal.sketches.reveal(note.id)).toHaveLength(1);
    await journal.sketches.finish(other.id, { ...done, isOwnNote: false });
    expect(await journal.sketches.reveal(note.id)).toHaveLength(0);
    expect(await entries()).toHaveLength(1);
  });

  it('goes, comes back and is erased with its note', async () => {
    const { journal, gameId } = await start();
    const { id, entryId } = await journal.sketches.start(
      { gameId, entryId: null },
      sheetWith(line(0, 0, 9, 9)),
    );
    await journal.sketches.finish(id, { ...done, name: 'Mill door' });
    await journal.sketches.remove(id);
    expect(await journal.trash.list()).toMatchObject([{ kind: 'sketch', title: 'Drawing in “Mill door”' }]);
    await journal.entries.remove(entryId);
    expect((await journal.trash.list()).map(({ kind }) => kind)).toEqual(['entry']);
    await journal.entries.restore(entryId);
    await journal.trash.restore('sketch', id);
    expect(await journal.sketches.list(gameId)).toHaveLength(1);
    await journal.entries.remove(entryId);
    expect(await journal.sketches.list(gameId)).toEqual([]);
    expect(await journal.sketches.find(id)).toBeNull();
    await journal.trash.eraseAll();
    expect(await journal.trash.list()).toEqual([]);
  });

  it('shows no drawing of a note with something hidden, and keeps its name', async () => {
    const { journal, gameId } = await start();
    const { id, entryId } = await journal.sketches.start(
      { gameId, entryId: null },
      sheetWith(line(0, 0, 9, 9)),
    );
    await journal.sketches.finish(id, { ...done, name: 'Who did it' });
    await journal.hidden.set(gameId, 'entry', entryId, { parts: ['drawings'], label: null });
    expect(await journal.sketches.list(gameId)).toEqual([]);
    await journal.hidden.set(gameId, 'entry', entryId, { parts: ['text'], label: 'Later' });
    expect(await journal.sketches.list(gameId)).toEqual([]);
    await journal.sketches.remove(id);
    expect(JSON.stringify(await journal.trash.list())).not.toContain('Who did it');
  });
});
