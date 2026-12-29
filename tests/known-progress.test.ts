import { noCounter } from '@/domain/journal/counter';
import type { Entry } from '@/domain/journal/entry';
import { knownProgress } from '@/domain/journal/known-progress';

const goal = (change: Partial<Entry> = {}) =>
  ({
    kind: 'todo',
    parentId: null,
    hidden: [],
    doneAt: null,
    counter: noCounter,
    steps: [],
    ...change,
  }) as Entry;
const counter = (count: number, target: number | null) => ({ counter: { ...noCounter, count, target } });
const done = { doneAt: '2026-12-01T00:00:00.000Z' };

it('counts every goal the same, and leaves out what has no total', () => {
  expect(knownProgress([goal(done), goal(), goal(counter(25, 100)), goal(counter(7, null))])).toEqual({
    percent: 41.7,
    counted: 3,
    left: 1,
  });
});

it('says nothing without goals to measure, and never lets a hidden one show', () => {
  expect(knownProgress([])).toBeNull();
  expect(knownProgress([goal(counter(3, null)), goal(done)])).toBeNull();
  expect(knownProgress([goal(done), goal(done), goal({ hidden: ['target'] })])).toMatchObject({
    counted: 2,
    left: 0,
  });
});

it('counts a checklist once, and is only 100 when everything is done', () => {
  const step = (id: string, doneAt: string | null) => ({ id, text: id, optional: false, doneAt });
  const list = goal({ steps: [step('a', done.doneAt), step('b', null)] });
  expect(knownProgress([list, goal({ parentId: 'x' }), goal(done)])?.percent).toBe(75);
  const nearly = [...Array.from({ length: 1999 }, () => goal(done)), goal(counter(99, 100))];
  expect(knownProgress(nearly)?.percent).toBe(99.9);
  expect(knownProgress([goal(done), goal(done)])?.percent).toBe(100);
});
