import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { BackLink } from '@/components/back-link';
import { Button } from '@/components/button';
import { Chip } from '@/components/chip';
import { doneWord, useEntryActions, writeEntry } from '@/components/entries';
import { Problem, useSave } from '@/components/form-screen';
import { HiddenNotice } from '@/components/hidden';
import { usePinFacts, type ShownPin } from '@/components/map-pin';
import { MapView } from '@/components/map-view';
import { Panel } from '@/components/panel';
import { Screen } from '@/components/screen';
import { useStripBack } from '@/components/strip-back';
import { useUndo } from '@/components/undo';
import { backTo, openPerson, openPlace, openPlaces, writeMap } from '@/components/world-links';
import { isFact } from '@/domain/finds';
import type { GameMap, MapView as Where, Spot } from '@/domain/map';
import { useEntries, useJournal, useMaps, useRevealed } from '@/state/journal-provider';
import { borderWidth, space, useStyles, type Theme } from '@/theme';
import { maxReadingWidth, useLayout, useScreenInsets } from '@/theme/layout';

export default function MapScreen() {
  const { id, map: mapId, pin } = useLocalSearchParams<{ id: string; map: string; pin?: string }>();
  const maps = useMaps(id);
  const saved = maps?.find((item) => item.id === mapId);
  const revealed = useRevealed('map', saved);
  const { record: map } = revealed;
  const back = <BackLink onPress={() => backTo(() => openPlaces(id))} />;
  if (!maps || (saved && !map)) return <Screen />;
  if (!saved || !map) {
    return (
      <Screen>
        {back}
        <AppText variant="screenTitle">This map isn&apos;t in your journal</AppText>
      </Screen>
    );
  }
  if (saved.hidden.length > 0 && !revealed.isOpen && map.pictureId === '') {
    return (
      <Screen>
        {back}
        <AppText variant="screenTitle">{saved.name}</AppText>
        <HiddenNotice kind="map" record={saved} revealed={revealed} />
      </Screen>
    );
  }
  return <MapPage key={map.id} map={map} others={maps} startPin={pin} />;
}

/** The middle of the screen picks a spot: for a new pin when `pin` is null, or to move one. */
type Aim = { pin: ShownPin | null };

function MapPage({ map, others, startPin }: { map: GameMap; others: GameMap[]; startPin?: string }) {
  const { id, gameId } = map;
  const { maps: journal } = useJournal();
  const styles = useStyles(makeStyles);
  const insets = useScreenInsets();
  const find = usePinFacts(gameId);
  const offerUndo = useUndo();
  const { problem, run } = useSave();
  // Beside the clock on iPhone Duo, Back is in the strip and the map needs the room.
  const { inClockStrip } = useLayout();
  const back = () => backTo(() => openPlaces(gameId));
  useStripBack(back);
  const [view, setView] = useState<Where>();
  const [picked, setPicked] = useState<{ id: string; isLow: boolean } | null>(
    startPin ? { id: startPin, isLow: false } : null,
  );
  const [aim, setAim] = useState<Aim | null>(null);
  const pins = find?.(map.pins) ?? [];
  const pin = pins.find((item) => item.id === picked?.id);

  const dropAt = ({ x, y }: Spot) => {
    setPicked(null);
    setAim(null);
    router.push({
      pathname: '/game/[id]/pin',
      params: { id: gameId, map: id, x: String(x), y: String(y) },
    });
  };
  const put = () => {
    const spot = view ?? { x: 0.5, y: 0.5 };
    if (!aim?.pin) return dropAt(spot);
    const { id: pinId, x, y } = aim.pin;
    void run(async () => {
      await journal.movePin(pinId, spot);
      setAim(null);
      offerUndo('Moved the pin', () => journal.movePin(pinId, { x, y }));
    });
  };
  const takeOff = ({ id: pinId }: ShownPin) =>
    run(async () => {
      await journal.removePin(pinId);
      setPicked(null);
      offerUndo('Took the pin off the map', () => journal.restorePin(pinId));
    });

  const title =
    others.length > 1 ? (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={inClockStrip && styles.fill}>
        <View accessibilityRole="radiogroup" style={styles.row}>
          {others.map((other) => (
            <Chip
              key={other.id}
              role="radio"
              label={other.id === id ? map.name : other.name}
              selected={other.id === id}
              onPress={() => router.setParams({ map: other.id, pin: undefined })}
            />
          ))}
        </View>
      </ScrollView>
    ) : (
      <AppText variant="cardTitle" numberOfLines={1} style={inClockStrip && styles.fill}>
        {map.name}
      </AppText>
    );

  return (
    <View style={[styles.page, { paddingLeft: insets.left, paddingRight: insets.right }]}>
      {/* Dragging the map sideways must not go back. */}
      <Stack.Screen options={{ gestureEnabled: false }} />
      <View style={[styles.bar, { paddingTop: insets.top + space.xs }]}>
        <View style={styles.row}>
          {inClockStrip ? title : <BackLink onPress={back} />}
          <View style={styles.buttons}>
            <Button label="Edit" kind="quiet" small onPress={() => writeMap(gameId, { map: id })} />
            <Button
              label="+ Pin"
              small
              disabled={Boolean(aim)}
              onPress={() => {
                setPicked(null);
                setAim({ pin: null });
              }}
            />
          </View>
        </View>
        {!inClockStrip && title}
      </View>
      <View style={styles.map}>
        <MapView
          pictureId={map.pictureId}
          name={map.name}
          pins={pins.filter((item) => item.id !== aim?.pin?.id)}
          selected={pin?.id ?? null}
          view={view}
          onView={setView}
          focus={map.pins.find((item) => item.id === startPin)}
          aiming={Boolean(aim)}
          onPin={(next, isLow) => setPicked(next && { id: next.id, isLow })}
          onHold={dropAt}
        />
        {(aim || pin || problem || map.pins.length === 0) && (
          <View
            pointerEvents="box-none"
            style={[styles.card, picked?.isLow && !aim ? styles.top : styles.bottom]}>
            {aim ? (
              <Panel main label={aim.pin ? 'Move the pin' : 'New pin'}>
                <AppText>Move the map until the pin is on the right spot.</AppText>
                <Problem text={problem} />
                <View style={styles.row}>
                  <View style={styles.fill}>
                    <Button label="Put it here" small onPress={put} />
                  </View>
                  <View style={styles.fill}>
                    <Button label="Cancel" kind="quiet" small onPress={() => setAim(null)} />
                  </View>
                </View>
              </Panel>
            ) : pin ? (
              <PinCard
                key={pin.id}
                pin={pin}
                problem={problem}
                onMove={() => {
                  // Starts with the pin where it is now.
                  setView((now) => ({ x: pin.x, y: pin.y, zoom: now?.zoom ?? 2 }));
                  setAim({ pin });
                }}
                onRemove={() => takeOff(pin)}
                onClose={() => setPicked(null)}
              />
            ) : (
              <Panel label="No pins yet">
                <AppText>Hold a spot on the map to drop a pin there.</AppText>
                <Problem text={problem} />
              </Panel>
            )}
          </View>
        )}
      </View>
    </View>
  );
}

type CardProps = {
  pin: ShownPin;
  problem: string | null;
  onMove: () => void;
  onRemove: () => void;
  onClose: () => void;
};

/** What a pin stands for, and what can be done with it here. */
function PinCard({ pin: { facts }, problem, onMove, onRemove, onClose }: CardProps) {
  const styles = useStyles(makeStyles);
  const { record, label, what, about, done } = facts;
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
    else writeEntry({ id: gameId, entry: record.entry.id });
  };
  const entry =
    record.kind === 'entry' && record.entry.kind !== 'note' && !isFact(record.entry) ? record.entry : null;
  return (
    <Panel main label={what} note={done ? 'Finished' : undefined}>
      <View>
        <AppText numberOfLines={3}>{label}</AppText>
        {about !== '' && <AppText variant="small">{about}</AppText>}
      </View>
      <Problem text={failed ? "That didn't save. Try again." : problem} />
      <View style={styles.row}>
        <View style={styles.fill}>
          <Button label="Open" small accessibilityLabel={`Open ${label}`} onPress={open} />
        </View>
        {entry && (
          <View style={styles.fill}>
            <Button
              label={done ? 'Reopen' : doneWord(entry)}
              kind="quiet"
              small
              onPress={() => void toggle(entry)}
            />
          </View>
        )}
      </View>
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
    </Panel>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    page: { flex: 1, backgroundColor: colors.background },
    bar: {
      paddingHorizontal: space.md,
      paddingBottom: space.sm,
      gap: space.sm,
      borderBottomWidth: borderWidth,
      borderColor: colors.mainLine,
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    buttons: { flexDirection: 'row', gap: space.sm, marginLeft: 'auto' },
    fill: { flex: 1 },
    map: { flex: 1 },
    card: { position: 'absolute', left: space.md, right: space.md, maxWidth: maxReadingWidth, zIndex: 3 },
    top: { top: space.md },
    bottom: { bottom: space.lg },
  });
