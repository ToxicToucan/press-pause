/** The card of the pin that was tapped. */

import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { doneWord, useEntryActions, writeEntry } from '@/components/journal/entry-actions';
import { Problem } from '@/components/page/form-screen';
import { Panel } from '@/components/page/panel';
import { openPerson, openPlace, openRead, writePerson, writePlace } from '@/components/journal/game-routes';
import { canSolve } from '@/domain/journal/note-categories';
import { useEntries } from '@/state/records';
import { space, useStyles, type Theme } from '@/theme';

import type { ShownPin } from './map-pin';

type CardProps = {
  pin: ShownPin;
  problem: string | null;
  /** Left out where the map is only looked at. Its own page can move and remove a pin. */
  onMove?: () => void;
  onRemove?: () => void;
  onClose: () => void;
};

/** What a pin stands for, and what can be done with it here. */
export function PinCard({ pin: { facts }, problem, onMove, onRemove, onClose }: CardProps) {
  const styles = useStyles(makeStyles);
  const { record, label, what, about, done } = facts;
  // A pin can stand for three kinds of things, and each has its own page and its own form.
  const gameId =
    record.kind === 'place'
      ? record.place.gameId
      : record.kind === 'person'
        ? record.person.gameId
        : record.entry.gameId;
  const entries = useEntries(gameId) ?? [];
  const { toggle, failed } = useEntryActions(entries);
  const open = () => {
    if (record.kind === 'place') openPlace(gameId, record.place.id);
    else if (record.kind === 'person') openPerson(gameId, record.person.id);
    else openRead({ id: gameId, entry: record.entry.id });
  };
  /** Its name and kind are in the journal, so that is what changes. */
  const edit = () => {
    if (record.kind === 'place') writePlace(gameId, { place: record.place.id });
    else if (record.kind === 'person') writePerson(gameId, record.person.id);
    else writeEntry({ id: gameId, entry: record.entry.id });
  };
  /** The shared form for a note, about the same thing as the pin. */
  const write = () =>
    writeEntry({
      id: gameId,
      ...(record.kind === 'place'
        ? { place: record.place.id }
        : record.kind === 'person'
          ? { person: record.person.id }
          : { about: record.entry.id }),
    });
  const entry =
    record.kind === 'entry' && (record.entry.kind === 'todo' || canSolve(record.entry)) ? record.entry : null;
  return (
    <Panel main label={what} note={done ? 'Finished' : undefined}>
      <View style={styles.row}>
        <View style={styles.fill}>
          <AppText numberOfLines={3}>{label}</AppText>
          {about !== '' && <AppText variant="small">{about}</AppText>}
        </View>
        {entry && (
          <Button
            label={done ? 'Open again' : doneWord(entry)}
            kind="quiet"
            small
            onPress={() => void toggle(entry)}
          />
        )}
      </View>
      <Problem text={failed ? "That didn't save. Try again." : problem} />
      <View style={styles.row}>
        <View style={styles.fill}>
          <Button label="+ Note" small accessibilityLabel={`Write a note about ${label}`} onPress={write} />
        </View>
        {onMove && (
          <View style={styles.fill}>
            <Button label="Edit" kind="quiet" small accessibilityLabel={`Edit ${label}`} onPress={edit} />
          </View>
        )}
        <View style={styles.fill}>
          <Button label="Open" kind="quiet" small accessibilityLabel={`Open ${label}`} onPress={open} />
        </View>
        {!onMove && (
          <View style={styles.fill}>
            <Button label="Close" kind="quiet" small onPress={onClose} />
          </View>
        )}
      </View>
      {onMove && (
        <View style={styles.row}>
          <View style={styles.fill}>
            <Button label="Move" kind="quiet" small accessibilityLabel="Move the pin" onPress={onMove} />
          </View>
          <View style={styles.fill}>
            <Button
              label="Remove"
              kind="quiet"
              small
              accessibilityLabel="Remove the pin"
              accessibilityHint="Only takes it off the map. It stays in your journal."
              onPress={onRemove}
            />
          </View>
          <View style={styles.fill}>
            <Button label="Close" kind="quiet" small onPress={onClose} />
          </View>
        </View>
      )}
    </Panel>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    fill: { flex: 1 },
  });
