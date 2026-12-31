/** Notes kept for a script. */

import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { photoCode } from '@/domain/pictures/picture';
import { describeUse, notesOf, type ScriptNote, type ScriptPage } from '@/domain/writing/script';
import { useJournal } from '@/state/journal-context';
import { useScripts } from '@/state/preferences';
import { useScript } from '@/state/records';
import type { NoteRef } from '@/storage/scripts';
import { space, useStyles, type Theme } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Check } from '@/components/ui/check-row';
import { useShakeThenHold } from '@/components/touch/motion';
import { Menu, type MenuItem } from '@/components/ui/menu';
import { Panel } from '@/components/page/panel';
import { Thumbnail } from '@/components/pictures/photo-list';
import { useUndo } from '@/components/ui/undo';
import { useShowMore } from '@/components/ui/use-show-more';
import { addToScript, openPerson, openPlace, openRead } from '@/components/journal/game-routes';

/** The page of the thing itself, in the journal. */
function openSource(id: string, { source, sourceId }: NoteRef) {
  if (source === 'person') openPerson(id, sourceId);
  else if (source === 'place') openPlace(id, sourceId);
  else if (source === 'photo') {
    router.push({ pathname: '/game/[id]/photo', params: { id, photo: sourceId } });
  } else if (source === 'session') openRead({ id, session: sourceId });
  else if (source === 'review') openRead({ id, thought: sourceId });
  else if (source === 'game') openRead({ id, about: 'review' });
  else openRead({ id, entry: sourceId });
}

/** Saves, says so with Undo, and offers to try again when it fails. */
function useAttempt() {
  const offer = useUndo();
  return function attempt<T>(save: () => Promise<T>, said: string, undo: (saved: T) => Promise<unknown>) {
    save().then(
      (saved) => offer(said, () => undo(saved)),
      () => offer("That didn't save", save, 'Try again'),
    );
  };
}

/** For the menu of something in the journal: a way into the script, or out of it. Nothing while scripts are off. */
export function useScriptUse(ref: (NoteRef & { gameId: string }) | null): MenuItem[] {
  const { scripts } = useJournal();
  const attempt = useAttempt();
  const isOn = useScripts();
  const page = useScript((isOn && ref?.gameId) || '');
  if (!isOn || !ref || !page) return [];
  const mine = page.notes.filter(
    ({ source, sourceId }) => source === ref.source && sourceId === ref.sourceId,
  );
  if (mine.length > 0) {
    return [
      {
        label: 'Take out of script',
        onPress: () =>
          attempt(
            () => scripts.takeOut(mine.map(({ id }) => id)),
            'Taken out of the script. The note itself stays',
            scripts.putBack,
          ),
      },
    ];
  }
  return [
    {
      label: 'Use in script',
      onPress: () =>
        attempt(
          () => scripts.addNotes(ref.gameId, null, [ref]),
          'Saved for the script',
          () => scripts.takeOutOf(ref.gameId, ref),
        ),
    },
  ];
}

type ListProps = { gameId: string; page: ScriptPage; partId: string | null };

const shownAtFirst = 12;

/** What is in a part, to tick off once it is used, or what still waits for one. */
function NoteList({ gameId, page, partId }: ListProps) {
  const { scripts } = useJournal();
  const attempt = useAttempt();
  const [held, setHeld] = useState<ScriptNote | null>(null);
  const [isMoving, setIsMoving] = useState(false);
  // The notes that wait for this part of the script. They can be used, moved to another part or taken out.
  const { shown, moreLabel, showMore } = useShowMore(shownAtFirst)(notesOf(page.notes, partId));
  const parts = (page.script?.parts ?? []).filter(({ id }) => id !== partId);
  const move = ({ id, partId: from }: ScriptNote, to: string | null, name: string) =>
    attempt(
      () => scripts.moveNote(id, to),
      to ? `Moved to ${name}` : 'Saved for later',
      () => scripts.moveNote(id, from),
    );
  return (
    <>
      <View>
        {shown.map((note, index) => (
          <NoteRow
            key={note.id}
            note={note}
            isFirst={index === 0}
            hasBox={partId !== null}
            onUse={() =>
              attempt(
                () => scripts.setUsed(note.id, !note.isUsed),
                note.isUsed ? 'Not used yet' : 'Used',
                () => scripts.setUsed(note.id, note.isUsed),
              )
            }
            onOpen={() => (note.canOpen ? openSource(gameId, note) : setHeld(note))}
            onHold={() => setHeld(note)}
          />
        ))}
        {moreLabel && <Button label={moreLabel} kind="quiet" small onPress={showMore} />}
      </View>
      {held && (
        <Menu
          title={isMoving ? 'Which part?' : held.about}
          onClose={() => {
            setHeld(null);
            setIsMoving(false);
          }}
          items={
            isMoving
              ? [
                  ...parts.map(({ id, title }) => ({
                    label: title,
                    onPress: () => move(held, id, title),
                  })),
                  ...(partId ? [{ label: 'No part yet', onPress: () => move(held, null, '') }] : []),
                ]
              : [
                  ...(held.canOpen ? [{ label: 'Read', onPress: () => openSource(gameId, held) }] : []),
                  ...(parts.length > 0
                    ? [
                        {
                          label: partId ? 'Move to another part...' : 'Put in a part...',
                          // The same menu stays up, with other choices in it.
                          onPress: () => {
                            setHeld(held);
                            setIsMoving(true);
                          },
                        },
                      ]
                    : []),
                  {
                    label: 'Take out of script',
                    onPress: () =>
                      attempt(
                        () => scripts.takeOut([held.id]),
                        'Taken out of the script. The note itself stays',
                        scripts.putBack,
                      ),
                  },
                ]
          }>
          <AppText numberOfLines={6}>{held.title}</AppText>
        </Menu>
      )}
    </>
  );
}

type RowProps = {
  note: ScriptNote;
  isFirst: boolean;
  hasBox: boolean;
  onUse: () => void;
  onOpen: () => void;
  onHold: () => void;
};

/** One note for the script, with a box to tick once it is used. */
function NoteRow({ note, isFirst, hasBox, onUse, onOpen, onHold }: RowProps) {
  const styles = useStyles(makeStyles);
  const { title, isUsed, pictureId } = note;
  const about = [note.about, note.hidesSome && 'something hidden'].filter(Boolean).join(', ');
  const held = useShakeThenHold(onHold);
  return (
    <View style={[styles.row, !isFirst && styles.line]}>
      {hasBox && <Check done={isUsed} label={`Used: ${title}`} onPress={onUse} />}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${about}`}
        accessibilityHint="Opens it to read"
        onPress={onOpen}
        onLongPress={held.hold}
        style={({ pressed }) => [styles.words, pressed && styles.pressed]}>
        <View style={styles.text}>
          <AppText numberOfLines={3} tone={isUsed ? 'textMuted' : 'text'}>
            {title}
          </AppText>
          <AppText variant="small">{about}</AppText>
        </View>
        {pictureId && <Thumbnail code={photoCode(pictureId)} size={48} />}
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`More actions for ${title}`}
        onPress={onHold}
        style={({ pressed }) => [styles.more, pressed && styles.pressed]}>
        <AppText variant="control" tone="textMuted">
          ...
        </AppText>
      </Pressable>
    </View>
  );
}

/** Under the page of a part. */
export function NotesToUse({ gameId, page, partId }: ListProps & { partId: string }) {
  const notes = notesOf(page.notes, partId);
  return (
    <Panel label="Notes to use" note={notes.length > 0 ? describeUse(notes) : undefined} fills={false}>
      {notes.length === 0 && (
        <AppText variant="small">What you want to say here, from what you wrote while playing.</AppText>
      )}
      <NoteList gameId={gameId} page={page} partId={partId} />
      <Button label="+ From your journal" kind="quiet" small onPress={() => addToScript(gameId, partId)} />
    </Panel>
  );
}

/** On the Script tab: everything that has no part yet, also before there is a script. */
export function SavedForScript({ gameId, page }: Omit<ListProps, 'partId'>) {
  const notes = notesOf(page.notes, null);
  return (
    <Panel
      label="Saved for the script"
      note={notes.length > 0 ? String(notes.length) : undefined}
      // The script takes the room that is left on the tab once there is one.
      fills={page.script ? undefined : true}>
      {notes.length === 0 && (
        <AppText variant="small">
          Pick “Use in script” in the menu of any note while you play, and it waits here.
        </AppText>
      )}
      <NoteList gameId={gameId} page={page} partId={null} />
      <Button label="+ From your journal" kind="quiet" small onPress={() => addToScript(gameId)} />
    </Panel>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    row: { flexDirection: 'row' },
    line: { borderTopWidth: 1, borderColor: colors.panelLine },
    words: {
      flex: 1,
      minHeight: 48,
      paddingVertical: space.sm,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
    },
    text: { flex: 1 },
    more: { width: 44, minHeight: 48, alignItems: 'center', paddingTop: space.sm },
    pressed: { opacity: 0.6 },
  });
