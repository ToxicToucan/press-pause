/** What can be done with a note or a to-do: open, tick, pin, move, share and delete. */

import { router } from 'expo-router';
import { useState } from 'react';

import { canStartOver, relatedOpenEntries, wordsOf, type Entry, type Step } from '@/domain/journal/entry';
import { entryKinds, type EntryKind } from '@/domain/journal/entry-kinds';
import { filingsFor, type Filing, type FindGroup } from '@/domain/journal/note-categories';
import { toWords } from '@/domain/writing/markdown';
import { buzz } from '@/state/haptics';
import { useJournal } from '@/state/journal-context';
import { useOwnTabs } from '@/state/records';
import { AppText } from '@/components/ui/app-text';
import { Menu, type MenuItem } from '@/components/ui/menu';
import type { SwipeButton } from '@/components/touch/swipe-row';
import { useScriptUse } from '@/components/scripts/script-notes';
import { ShareEntry } from '@/components/sketch/share-entry';
import { useUndo } from '@/components/ui/undo';

import { chooseHidden } from './spoilers';
import { countSpots, inSpots, withSpots } from './may-help';
import { openRead } from './game-routes';

export type WriteParams = {
  id: string;
  kind?: EntryKind;
  entry?: string;
  source?: string;
  /** What a new note is about, when that is another entry, such as the one a pin stands for. */
  about?: string;
  /** Someone or somewhere the new entry belongs with. */
  person?: string;
  place?: string;
  /** What a new to-do starts out as. */
  shape?: 'checklist' | 'counter';
  /** The section a new discovery starts in. */
  find?: FindGroup;
  /** The player's own tab it starts in. */
  tab?: string;
  /** The PDF a new note was made from, and where on which page: "12", "300" and "0.25". */
  guide?: string;
  page?: string;
  of?: string;
  within?: string;
};

/** Opens the form for a new entry, or for an old one when `entry` is set. To read one, use `openRead`. */
export const writeEntry = (params: WriteParams) => router.push({ pathname: '/game/[id]/write', params });

export const shorten = (text: string, most = 40) => {
  const letters = Array.from(toWords(text).replace(/\s+/g, ' ').trim());
  return letters.length > most ? `${letters.slice(0, most).join('').trim()}…` : letters.join('');
};

/** What went past its reminder in this change, in one sentence. */
export function describeReached(before: Pick<Entry, 'reminders'>, after: Entry): string | null {
  const reached = after.reminders.filter(
    ({ id, reachedAt }) => reachedAt && before.reminders.some((old) => old.id === id && !old.reachedAt),
  );
  if (reached.length === 0) return null;
  const todos = reached.flatMap(({ text }) => (text ? [`“${shorten(text)}”`] : []));
  const at = reached.map((reminder) => reminder.at).join(' and ');
  return `You reached ${at}${todos.length > 0 ? `. Added ${todos.join(' and ')} to your to-dos` : ''}`;
}

const openIt = ({ id, gameId }: Pick<Entry, 'id' | 'gameId'>) => ({
  open: () => openRead({ id: gameId, entry: id }),
});

export function doneWord({ kind }: Entry): string {
  return kind === 'discovery' ? 'Solved' : 'Finished';
}

/**
 * Everything that can be done to an entry without opening it. In Notepad mode it is open already, or a tap
 * away. `movesOf` adds what moves it among the others there.
 */
export function useEntryActions(
  all: Entry[],
  isInNotepad = false,
  movesOf: (entry: Entry) => MenuItem[] = () => [],
) {
  const everything = useJournal();
  const { entries: journal } = everything;
  const offerUndo = useUndo();
  const [failed, setFailed] = useState(false);

  async function attempt(action: () => Promise<void>) {
    setFailed(false);
    try {
      await action();
    } catch {
      setFailed(true);
    }
  }

  const toggle = (entry: Entry) =>
    attempt(async () => {
      const done = !entry.doneAt;
      await journal.setDone(entry.id, done);
      const verb = done ? doneWord(entry) : 'Opened again';
      // Finishing one never finishes the other, so say what is still open.
      const [related] = done ? relatedOpenEntries(entry, all) : [];
      const helps = done ? await countSpots(everything, entry.gameId, [entry.id]) : 0;
      // Two names have to fit in the bar.
      const said = `${verb} “${shorten(entry.text, related || helps > 0 ? 24 : 40)}”`;
      const more =
        helps > 0
          ? `. It may help ${inSpots(helps)}`
          : related
            ? `. “${shorten(related.text, 24)}” is still open`
            : '';
      offerUndo(
        said + more,
        () => journal.putBack(entry.id, entry),
        helps > 0 && !isInNotepad ? openIt(entry) : undefined,
      );
    });

  const count = (entry: Entry, amount: number) =>
    attempt(async () => {
      buzz('pick');
      const { before, after } = await journal.addToCount(entry.id, amount);
      const moved = Boolean(before.doneAt) !== Boolean(after.doneAt);
      if (after.doneAt && moved) buzz('done');
      const messages = [
        moved && `${after.doneAt ? 'Finished' : 'Opened again'} “${shorten(entry.text)}”`,
        describeReached(before, after),
      ].filter(Boolean);
      // The opposite button undoes a plain count, so only these get a message.
      if (messages.length === 0) return;
      const said = messages.join('. ');
      offerUndo(
        after.doneAt && moved ? await withSpots(said, everything, entry.gameId, [entry.id]) : said,
        () => journal.putBack(entry.id, before),
        isInNotepad ? undefined : openIt(entry),
      );
    });

  const toggleStep = ({ id, text, doneAt }: Step) =>
    attempt(async () => {
      const takeBack = await journal.tickStep(id, !doneAt);
      offerUndo(`${doneAt ? 'Opened again' : 'Finished'} “${shorten(text)}”`, takeBack);
    });

  const orderSteps = ({ id, steps }: Entry, order: string[], { text }: Step) =>
    attempt(async () => {
      await journal.orderSteps(id, order);
      offerUndo(`Moved “${shorten(text)}”`, () =>
        journal.orderSteps(
          id,
          steps.map((step) => step.id),
        ),
      );
    });

  const remove = ({ id, text }: { id: string; text: string }) =>
    attempt(async () => {
      await journal.remove(id);
      offerUndo(`Deleted “${shorten(text)}”`, () => journal.restore(id));
    });

  const pin = ({ id, pinned, text }: Entry) =>
    attempt(async () => {
      await journal.setPinned(id, !pinned);
      offerUndo(`${pinned ? 'Unpinned' : 'Pinned'} “${shorten(text)}”`, () => journal.setPinned(id, pinned));
    });

  /** What a swipe to the left on its row shows. */
  const swipes = (entry: Entry): SwipeButton[] => [
    { label: 'Edit', onPress: () => writeEntry({ id: entry.gameId, entry: entry.id }) },
    { label: entry.pinned ? 'Unpin' : 'Pin', onPress: () => void pin(entry) },
    { label: 'Delete', onPress: () => void remove(entry), isBad: true },
  ];

  const [held, setHeld] = useState<Entry | null>(null);
  /** The menu shows where it can go instead of what can be done. */
  const [isMoving, setIsMoving] = useState(false);
  const ownTabs = useOwnTabs(held?.gameId ?? '');
  const scriptUse = useScriptUse(held && { gameId: held.gameId, source: 'entry', sourceId: held.id });
  const filings = held ? filingsFor(held, ownTabs ?? []) : [];
  const file = (
    { id, gameId, text, kind, discoveryType, tabId, position }: Entry,
    label: string,
    filing: Filing,
  ) =>
    attempt(async () => {
      await journal.file(id, filing);
      offerUndo(
        await withSpots(`Moved “${shorten(text, 24)}” to ${label}`, everything, gameId, [id]),
        () => journal.file(id, { kind, discoveryType, tabId }, position),
        isInNotepad ? undefined : openIt({ id, gameId }),
      );
    });
  const menu = held && (
    <Menu
      title={isMoving ? 'Move to' : entryKinds[held.kind]}
      onClose={() => {
        setHeld(null);
        setIsMoving(false);
      }}
      items={
        isMoving
          ? filings.map(({ label, filing }) => ({
              label,
              onPress: () => void file(held, label, filing),
            }))
          : [
              {
                label: held.pinned ? 'Unpin' : 'Pin to top',
                onPress: () => void pin(held),
              },
              ...(held.kind === 'todo' && !held.parentId && !held.doneAt
                ? [
                    {
                      label: held.goalAt ? 'Not a goal any more' : 'Make it a goal',
                      onPress: () =>
                        void attempt(async () => {
                          const { id, goalAt, text } = held;
                          await journal.setGoal(id, !goalAt);
                          offerUndo(
                            `“${shorten(text)}” is ${goalAt ? 'no goal any more' : 'a goal now'}`,
                            () => journal.setGoal(id, Boolean(goalAt), goalAt),
                          );
                        }),
                    },
                  ]
                : []),
              ...movesOf(held),
              ...(filings.length > 0
                ? [
                    {
                      label: 'Move to...',
                      // The same menu stays up, with other choices in it.
                      onPress: () => {
                        setHeld(held);
                        setIsMoving(true);
                      },
                    },
                  ]
                : []),
              ...(canStartOver(held)
                ? [
                    {
                      label: 'Start over',
                      onPress: () =>
                        void attempt(async () => {
                          offerUndo(`Started “${shorten(held.text)}” over`, await journal.startOver(held.id));
                        }),
                    },
                  ]
                : []),
              ...scriptUse,
              ...(isInNotepad
                ? [
                    {
                      label: 'Details',
                      onPress: () => openRead({ id: held.gameId, entry: held.id }),
                    },
                    {
                      label: held.hidden.length > 0 ? 'Change what’s hidden' : 'Hide spoilers',
                      onPress: () => chooseHidden(held.gameId, 'entry', held.id),
                    },
                  ]
                : [
                    {
                      label: 'Listen',
                      onPress: () => openRead({ id: held.gameId, entry: held.id, play: 'yes' }),
                    },
                    {
                      label: 'Edit',
                      onPress: () => writeEntry({ id: held.gameId, entry: held.id }),
                    },
                  ]),
              { label: 'Share', onPress: () => setSharedId(held.id) },
              {
                label: 'Delete',
                onPress: () => void remove(held),
              },
            ]
      }>
      <AppText numberOfLines={3}>{wordsOf(held)}</AppText>
    </Menu>
  );

  const [sharedId, setSharedId] = useState<string | null>(null);
  // Looked up again, because in Notepad mode the last letters may have come after the menu.
  const shared = all.find(({ id }) => id === sharedId);
  const shareMenu = shared && <ShareEntry entry={shared} all={all} onClose={() => setSharedId(null)} />;

  return {
    failed,
    toggle,
    toggleStep,
    orderSteps,
    count,
    remove,
    swipes,
    hold: setHeld,
    menu: (
      <>
        {menu}
        {shareMenu}
      </>
    ),
  };
}
