/** Saves the names read from a picture of a game's screen, all of them in one go. */

import { blankEntry } from '@/domain/journal/entry';
import { blankPerson } from '@/domain/world/person';
import type { ScreenKind } from '@/domain/pictures/screen-text';

import type { Database, Sql } from './database';
import { retireDraft } from './drafts';
import type { EntryRepository } from './entries';
import type { RecordTools } from './record-tools';
import type { PersonRepository } from './people';
import type { PlaceRepository } from './places';

type NewName = { name: string; amount: number | null; about: string | null };
type Amount = { id: string; amount: number | null };
/** What a save did, which is all that undoing it needs. */
type SavedNames = { kind: ScreenKind; added: string[]; before: Amount[] };

type Repositories = {
  entries: Pick<EntryRepository, 'addIn' | 'setAmountIn'>;
  places: Pick<PlaceRepository, 'addIn'>;
  people: Pick<PersonRepository, 'addIn'>;
};

const tables = { item: 'entries', power: 'entries', place: 'places', person: 'people' } as const;

/** Saves the names from a picture of a game's screen, all of them or none. */
export function createScreenNameRepository(
  db: Database,
  { now }: RecordTools,
  { entries, places, people }: Repositories,
) {
  async function add(sql: Sql, gameId: string, kind: ScreenKind, { name, amount, about }: NewName) {
    if (kind === 'person') return people.addIn(sql, gameId, { ...blankPerson, name, description: about });
    if (kind === 'place') return places.addIn(sql, gameId, { name, notes: about, parentId: null });
    const { id } = await entries.addIn(sql, {
      gameId,
      kind: 'discovery',
      discoveryType: kind,
      text: name,
      details: about,
      counter: { ...blankEntry.counter, count: kind === 'item' ? amount : null },
    });
    return id;
  }

  async function setAmounts(sql: Sql, amounts: Amount[]): Promise<Amount[]> {
    const before: Amount[] = [];
    for (const { id, amount } of amounts) {
      before.push({ id, amount: await entries.setAmountIn(sql, id, amount) });
    }
    return before;
  }

  return {
    /** `draft` goes in the same save. */
    save: (
      gameId: string,
      kind: ScreenKind,
      { names, amounts, draft }: { names: NewName[]; amounts: Amount[]; draft?: string },
    ): Promise<SavedNames> =>
      db.transaction(async (sql) => {
        const added: string[] = [];
        for (const name of names) added.push(await add(sql, gameId, kind, name));
        // Saved in one moment they would come in any order. Notes show the newest first, places the oldest.
        const at = now().getTime();
        for (const [index, id] of added.entries()) {
          const earlier = tables[kind] === 'entries' ? index : added.length - index;
          await sql.run(
            `UPDATE ${tables[kind]} SET created_at = ? WHERE id = ?`,
            new Date(at - earlier).toISOString(),
            id,
          );
        }
        const before = await setAmounts(sql, amounts);
        if (draft) await retireDraft(sql, draft);
        return { kind, added, before };
      }),

    undo: ({ kind, added, before }: SavedNames): Promise<void> =>
      db.transaction(async (sql) => {
        const at = now().toISOString();
        for (const id of added) {
          await sql.run(
            `UPDATE ${tables[kind]} SET deleted_at = ?, updated_at = ?, version = version + 1 WHERE id = ?`,
            at,
            at,
            id,
          );
        }
        await setAmounts(sql, before);
      }),
  };
}

export type ScreenNameRepository = ReturnType<typeof createScreenNameRepository>;
