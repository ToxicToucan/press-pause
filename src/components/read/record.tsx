import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, type ReactNode } from 'react';

import { readingDocument, type SharedDocument } from '@/domain/document';
import type { Game } from '@/domain/game';
import type { HideableKind, HideableRecords } from '@/domain/hidden';
import { nothingToRead, type Reading } from '@/domain/reading';
import { useRevealed } from '@/state/journal-provider';

import { Button } from '../button';
import { Problem, useSave } from '../form-screen';
import { HiddenNotice } from '../hidden';
import { Gone } from '../missing-game';
import { Panel } from '../panel';
import { Passages, ReadingPage, useReading } from '../reading';
import { Screen } from '../screen';
import { useUndo } from '../undo';
import { backTo } from '../world-links';

/** What every page to read gets: which game, which record, and whether to start talking. */
export type ReadProps = {
  game: Pick<Game, 'id' | 'title'>;
  record: string;
  startsItself: boolean;
};

const backToGame = (id: string) => backTo(() => router.replace({ pathname: '/game/[id]', params: { id } }));

/** Leaves once what the page is about was deleted, here or in the form over it. */
export function useLeaveWhenGone(isThere: boolean | undefined, leave: () => void) {
  const wasThere = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (isThere) wasThere.current = true;
      else if (isThere === false && wasThere.current) leave();
    }, [isThere, leave]),
  );
}

/** The way back, which is also taken when the record is deleted. */
function useBack(gameId: string, saved: unknown) {
  const back = useCallback(() => backToGame(gameId), [gameId]);
  useLeaveWhenGone(saved === undefined ? undefined : saved !== null, back);
  return back;
}

type RecordProps<K extends HideableKind> = Omit<ReadProps, 'record'> & {
  kind: K;
  /** Without its hidden parts. Undefined while it loads, and null when it isn't there. */
  saved: HideableRecords[K] | null | undefined;
  read: (record: HideableRecords[K]) => Reading;
  /** The file Share makes of it, from the record without its hidden parts. Null when it is hidden. */
  toFile: (record: HideableRecords[K]) => SharedDocument | null;
  onEdit: () => void;
  /** `isWhole` is false while something about it is hidden. */
  children: (
    record: HideableRecords[K],
    reading: ReturnType<typeof useReading> & Pick<Reading, 'passages'>,
    isWhole: boolean,
  ) => ReactNode;
};

/** A page to read about something that can have hidden parts. Those stay hidden, and unheard, until the player shows them. */
export function ReadRecord<K extends HideableKind>({
  game,
  kind,
  saved,
  read,
  toFile,
  startsItself,
  onEdit,
  children,
}: RecordProps<K>) {
  const revealed = useRevealed(kind, saved);
  const { record, isOpen } = revealed;
  const words = record ? read(record) : nothingToRead;
  const reading = useReading(words, startsItself);
  const back = useBack(game.id, saved);
  if (saved === undefined || (saved && !record)) return <Screen />;
  return (
    <ReadingPage
      title={game.title}
      reading={reading}
      onBack={back}
      onEdit={saved ? onEdit : undefined}
      file={saved ? toFile(saved) : undefined}
      leavesOut={Boolean(saved && saved.hidden.length > 0)}>
      {!saved || !record ? (
        <Gone text="This is no longer here." />
      ) : (
        <>
          <HiddenNotice kind={kind} record={saved} revealed={revealed} />
          {children(record, { ...reading, passages: words.passages }, isOpen || saved.hidden.length === 0)}
        </>
      )}
    </ReadingPage>
  );
}

/** For a text without a name of its own. The game is its name. */
export const gameDocument = (title: string, label: string, reading: Reading) =>
  readingDocument(reading, { title, about: label, name: `${title} ${label}` });

type TextProps = Omit<ReadProps, 'record'> & {
  /** Undefined while it loads, and null when it isn't there. */
  saved: Reading | null | undefined;
  label: string;
  /** What the shared file calls it, next to the game. */
  fileLabel: string;
  note?: string;
  onEdit: () => void;
  children?: ReactNode;
};

/** A page to read one text that has no parts to hide. */
export function ReadText({ game, saved, label, fileLabel, note, startsItself, onEdit, children }: TextProps) {
  const reading = useReading(saved ?? nothingToRead, startsItself);
  const back = useBack(game.id, saved);
  if (saved === undefined) return <Screen />;
  return (
    <ReadingPage
      title={game.title}
      reading={reading}
      onBack={back}
      onEdit={saved ? onEdit : undefined}
      file={saved ? gameDocument(game.title, fileLabel, saved) : undefined}>
      {!saved ? (
        <Gone text="This is no longer here." />
      ) : (
        <>
          <Panel main label={label} note={note}>
            <Passages gameId={game.id} {...reading} passages={saved.passages} />
          </Panel>
          {children}
        </>
      )}
    </ReadingPage>
  );
}

type DeleteProps = {
  said: string;
  remove: () => Promise<unknown>;
  restore: () => Promise<unknown>;
};

/** The page closes by itself once it is gone. */
export function DeleteButton({ said, remove, restore }: DeleteProps) {
  const offerUndo = useUndo();
  const { saving, problem, run } = useSave();
  return (
    <>
      <Problem text={problem} />
      <Button
        label="Delete"
        kind="quiet"
        disabled={saving}
        onPress={() =>
          void run(async () => {
            await remove();
            offerUndo(said, restore);
          })
        }
      />
    </>
  );
}
