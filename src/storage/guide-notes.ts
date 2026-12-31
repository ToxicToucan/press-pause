/** Saves the notes and to-dos a player made from a guide's page, all of them in one go. */

import type { FromGuide } from '@/domain/journal/guide-parts';

import type { Database } from './database';
import { retireDraft } from './drafts';
import type { EntryRepository } from './entries';
import type { RecordTools } from './record-tools';

type NewOnes = { made: FromGuide[]; areGoals: boolean; draft?: string };

/** Saves what the player picked from a guide as notes and to-dos, all in one save. */
export function createGuideNoteRepository(
  db: Database,
  { now }: RecordTools,
  entries: Pick<EntryRepository, 'addIn' | 'markGoalIn'>,
) {
  return {
    /** Gives the ids of what was added. */
    save: (gameId: string, { made, areGoals, draft }: NewOnes): Promise<string[]> =>
      db.transaction(async (sql) => {
        const added: string[] = [];
        const at = now().getTime();
        for (const [index, { kind, text, steps }] of made.entries()) {
          const { id } = await entries.addIn(sql, {
            gameId,
            kind,
            text,
            steps: steps.map((step) => ({ id: null, text: step, optional: false })),
          });
          added.push(id);
          if (kind === 'todo' && areGoals) {
            await entries.markGoalIn(sql, id, new Date(at + index).toISOString());
          }
          // The journal shows the newest first, and this keeps the order of the page.
          await sql.run(
            'UPDATE entries SET created_at = ? WHERE id = ?',
            new Date(at - index).toISOString(),
            id,
          );
        }
        if (draft) await retireDraft(sql, draft);
        return added;
      }),

    /** Takes back what `save` added. */
    undo: (ids: readonly string[]): Promise<void> =>
      db.transaction(async (sql) => {
        const at = now().toISOString();
        for (const id of ids) {
          await sql.run(
            'UPDATE entries SET deleted_at = ?, updated_at = ?, version = version + 1 WHERE id = ?',
            at,
            at,
            id,
          );
        }
      }),
  };
}

export type GuideNoteRepository = ReturnType<typeof createGuideNoteRepository>;
