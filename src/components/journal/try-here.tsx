/** Try it here: what an item might be good for. It only suggests. */

import { Pressable, StyleSheet, View } from 'react-native';

import { whatItNeeds } from '@/domain/journal/clues';
import type { Entry } from '@/domain/journal/entry';
import { groupOf } from '@/domain/journal/note-categories';
import { toWords } from '@/domain/writing/markdown';
import { doors, stateOf } from '@/domain/maps/stamps';
import { doorSpot, noteSpot, triesFor, type TrySpot } from '@/domain/journal/try-here';
import { useJournal } from '@/state/journal-context';
import { useMaps, useRuledOutUses } from '@/state/records';
import { space, useTheme } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { DoorIcon } from '@/components/maps/door-icon';
import { Problem, useSave } from '@/components/page/form-screen';
import { LinkRow } from '@/components/ui/link-row';
import { Panel } from '@/components/page/panel';
import { TabGlyph } from '@/components/tabs/tab-box';
import { useUndo } from '@/components/ui/undo';
import { CloseMark } from '@/components/page/window-buttons';
import { openMapNear, openPlaces, openRead } from './game-routes';

/** What this may be good for, without what the player said it isn't. */
export function useTrySuggestions(entry: Entry, all: Entry[]) {
  const maps = useMaps(entry.gameId);
  const notHere = useRuledOutUses(entry.gameId);
  return maps && notHere ? triesFor(entry, all, maps, notHere) : { doors: [], notes: [] };
}

type Props = { entry: Entry; all: Entry[]; tries: ReturnType<typeof useTrySuggestions> };

/** What the player wrote down that this may be good for. It only suggests: nothing is opened or solved here. */
export function TryHere({ entry, all, tries }: Props) {
  const { goings } = useJournal();
  const { colors } = useTheme();
  const offerUndo = useUndo();
  const { problem, run } = useSave();
  // Doors and notes become rows of the same kind, so the list below doesn't have to know which is which.
  const rows = [
    ...tries.doors.map((shut) => {
      const { map, door, spot } = shut;
      const state = stateOf(door);
      return {
        spot: doorSpot(shut),
        picture: <DoorIcon state={state} />,
        label: state === 'locked' ? 'Locked door' : `Door: ${doors[state].toLowerCase()}`,
        about: `Needs “${door.needs}” · ${map.name}`,
        open: () => openMapNear(entry.gameId, map.id, spot),
      };
    }),
    ...tries.notes.map((note) => {
      const needs = whatItNeeds(note, all);
      return {
        spot: noteSpot(note),
        picture: (
          <View style={styles.icon}>
            <TabGlyph name={groupOf(note) ?? 'notes'} color={colors.text} />
          </View>
        ),
        label: toWords(note.text),
        about: [needs && `Needs “${needs}”`, note.place].filter(Boolean).join(' · '),
        open: () => openRead({ id: entry.gameId, entry: note.id }),
      };
    }),
  ];
  if (rows.length === 0) return null;
  // "Not here" is remembered for this thing and this spot, so the same idea doesn't come back.
  const wave = (spot: TrySpot, label: string) =>
    run(async () => {
      const id = await goings.setNotHere(entry.gameId, entry.id, spot);
      offerUndo(`“${label}” won’t be suggested here`, () => goings.putBackHere(id));
    });
  return (
    <Panel main label="Try it here" note={String(rows.length)}>
      <View>
        {rows.map(({ spot, open, ...row }) => (
          <View key={spot.entryId ?? `${spot.mapId}/${spot.door}`} style={styles.row}>
            <View style={styles.words}>
              <LinkRow {...row} onPress={open} />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Not here: ${row.label}`}
              accessibilityHint="Takes it off this list and changes nothing else"
              onPress={() => void wave(spot, row.label)}
              style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
              <CloseMark color={colors.textMuted} />
            </Pressable>
          </View>
        ))}
      </View>
      <Problem text={problem} />
      <Pressable accessibilityRole="button" onPress={() => openPlaces(entry.gameId)} style={styles.all}>
        <AppText tone="link">Everything to come back to</AppText>
      </Pressable>
    </Panel>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  words: { flex: 1 },
  icon: { width: 32, alignItems: 'center' },
  close: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  all: { minHeight: 44, justifyContent: 'center' },
  pressed: { opacity: 0.6 },
});
