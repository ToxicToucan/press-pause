/** The form for a map: its name and its picture. */

import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Chip, Chips } from '@/components/ui/chip';
import { Field } from '@/components/writing/field';
import { FormScreen, Problem, useSave } from '@/components/page/form-screen';
import { HiddenGate, HideButton } from '@/components/journal/spoilers';
import { usePinFacts } from '@/components/maps/map-pin';
import { MapPeek } from '@/components/maps/map-view';
import { useCancel } from '@/components/page/use-cancel';
import { WayButton } from '@/components/ui/way-button';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { useUndo } from '@/components/ui/undo';
import { drawMap, openMap, openPlaces } from '@/components/journal/game-routes';
import type { Game } from '@/domain/games/game';
import { isSmallMap, mapSearch, sheet, type GameMap } from '@/domain/maps/map';
import { centered, type Photo } from '@/domain/pictures/picture';
import { foldName, placeTree } from '@/domain/world/place';
import { useDraft } from '@/state/drafts';
import { useJournal } from '@/state/journal-context';
import { useGame, useMaps, usePlaces, useRevealed } from '@/state/records';
import { alsoInAlbum } from '@/state/pictures/photo-album';
import { mapSide, pastePhoto, pickPhoto, searchForPicture, type ShownPhoto } from '@/state/pictures/photos';
import { space } from '@/theme';

/** A photo that isn't saved yet. */
const toShown = ({ data, width, height }: Photo): ShownPhoto => ({
  uri: `data:image/jpeg;base64,${data}`,
  width,
  height,
  crop: centered,
  fitting: null,
});

/** The form for a new map, or to change the name or the picture of one. */
export default function MapFormScreen() {
  const { id, map: mapId, picture } = useLocalSearchParams<{ id: string; map?: string; picture?: string }>();
  const game = useGame(id);
  const maps = useMaps(id);
  const saved = maps?.find((item) => item.id === mapId);
  const revealed = useRevealed('map', saved);
  const { record: map } = revealed;
  const draft = useDraft<string>(['map', id, mapId].filter(Boolean).join('/'));
  const close = () => leavePage(() => openPlaces(id));
  const cancel = useCancel(draft, close);
  if (!game || !maps || draft.saved === undefined || (saved && !map)) return <Screen />;
  if (saved && saved.hidden.length > 0 && !revealed.isOpen) {
    return <HiddenGate title={game.title} kind="map" record={saved} revealed={revealed} onCancel={close} />;
  }
  return (
    <FormScreen title={game.title} onCancel={cancel}>
      {mapId && !map ? (
        <AppText variant="screenTitle">This map isn&apos;t in your journal</AppText>
      ) : (
        <MapForm
          key={mapId}
          game={game}
          map={map ?? null}
          picture={picture ?? null}
          startName={draft.saved ?? map?.name ?? ''}
          onDraft={draft.keep}
          onClose={async () => {
            await draft.clear();
            close();
          }}
        />
      )}
    </FormScreen>
  );
}

type Props = {
  game: Game;
  /** Null for a new one. */
  map: GameMap | null;
  /** The id of a picture in the journal to start from. */
  picture: string | null;
  startName: string;
  onDraft: (name: string) => void;
  onClose: () => Promise<void>;
};

const mostPlaces = 6;

/** The form itself. A new map starts with a photo, a picture from the web, or an empty sheet to draw on. */
function MapForm({ game, map, picture, startName, onDraft, onClose }: Props) {
  const gameId = game.id;
  const whole = useJournal();
  const { maps: journal } = whole;
  const find = usePinFacts(gameId);
  const offerUndo = useUndo();
  const { saving, problem, run, clearProblem } = useSave();
  const [name, setName] = useState(startName);
  const [hasSearched, setSearched] = useState(false);
  const places = usePlaces(gameId) ?? [];
  const [photo, setPhoto] = useState<Photo | null>(null);
  const shown = map ?? {
    pictureId: picture ?? sheet,
    canvas: null,
    drawing: null,
    fog: null,
    here: null,
    north: 0,
    turn: 0,
    offLayers: [],
  };
  /** Nothing to look at yet: the player still says how to add one. */
  const isStart = !map && !photo && !picture;
  const pins = map && find ? find(map.pins) : [];

  // A hidden name isn't offered, or it would end up in a search.
  const known = placeTree(places).flatMap(({ place }) => (place.hidden.includes('name') ? [] : [place.name]));
  const typed = foldName(name);
  const isPicked = known.some((place) => foldName(place) === typed);
  const offered = [...new Set(known)]
    .filter((place) => isPicked || foldName(place).includes(typed))
    .sort((a, b) => Number(foldName(b) === typed) - Number(foldName(a) === typed))
    .slice(0, mostPlaces);
  const words = mapSearch(game.title, name);

  const change = (text: string) => {
    setName(text);
    clearProblem();
    onDraft(text);
  };
  // The ways to get a picture. They only differ in where it comes from.
  const get = (from: () => Promise<Photo | null>) => () =>
    run(async () => {
      const next = await from();
      if (next) setPhoto(next);
    });
  const search = () =>
    run(async () => {
      await searchForPicture(words);
      setSearched(true);
    });
  const draw = () =>
    run(async () => {
      const added = await journal.add(gameId, name, sheet);
      await onClose();
      drawMap(gameId, added);
    });
  const ways = [
    ['Choose', 'Choose from your photos', get(() => pickPhoto('library', mapSide))],
    ['Camera', 'Take a photo', get(() => pickPhoto('camera', mapSide))],
    ['Search web', `Search web for ${words}`, search],
    ['Paste', 'Paste a picture', get(() => pastePhoto(mapSide))],
  ] as const;
  // The next thing to tap after copying one in the browser.
  const isNext = (label: string) => label === 'Paste' && hasSearched && !photo;
  const save = () =>
    run(async () => {
      if (map) {
        const before = await journal.edit(map.id, name, photo ?? undefined);
        if (photo) {
          offerUndo(await alsoInAlbum(whole, [photo], 'Changed the map'), () =>
            journal.edit(map.id, before.name, before.pictureId),
          );
        }
        return await onClose();
      }
      const source = photo ?? picture;
      if (!source) return;
      const added = await journal.add(gameId, name, source);
      if (photo) {
        const said = 'Added the map';
        const message = await alsoInAlbum(whole, [photo], said);
        // The map opens by itself, so there is only something to say when a part went wrong.
        if (message !== said) offerUndo(message, () => journal.remove(added));
      }
      await onClose();
      openMap(gameId, added);
    });

  return (
    <>
      <Panel main label={map ? 'Map' : 'New map'}>
        {!isStart && <MapPeek map={shown} picture={photo && toShown(photo)} pins={pins} height={220} />}
        {photo && pins.length > 0 && (
          <AppText variant="small">
            Your pins stay where they were. If they no longer fit, pick another picture or move them after.
          </AppText>
        )}
        {photo && isSmallMap(photo) && (
          <AppText variant="small">
            This picture is small and gets blurry when you zoom in. On the web, open the large one before you
            copy it.
          </AppText>
        )}
        <Field
          label="Which place or floor"
          placeholder="Town, or Castle 2F"
          autoCapitalize="words"
          value={name}
          onChangeText={change}
        />
        {offered.length > 0 && (
          <Chips>
            {offered.map((place) => (
              <Chip
                key={place}
                role="checkbox"
                label={place}
                selected={foldName(place) === typed}
                onPress={() => change(foldName(place) === typed ? '' : place)}
              />
            ))}
          </Chips>
        )}
        {isStart && (
          <View style={{ gap: space.md }}>
            <WayButton
              icon="pen"
              label="Draw it"
              about="Your lines turn into rooms"
              isMain={!hasSearched}
              disabled={saving}
              onPress={draw}
            />
            <WayButton
              icon="search"
              label="Find one online"
              about={hasSearched ? `Looks for "${words}"` : 'Copy a picture, then paste it'}
              accessibilityLabel={`Search web for ${words}`}
              disabled={saving}
              onPress={search}
            />
            {hasSearched && (
              <AppText variant="small">
                On the web, tap a picture to open it, hold it and tap Copy. Then tap Paste here.
              </AppText>
            )}
            <WayButton
              icon="paste"
              label="Paste a picture"
              about="The one you copied"
              isMain={hasSearched}
              disabled={saving}
              onPress={ways[3][2]}
            />
            <WayButton
              icon="photo"
              label="Choose a picture"
              about="A screenshot from your photos"
              accessibilityLabel="Choose from your photos"
              disabled={saving}
              onPress={ways[0][2]}
            />
            <WayButton
              icon="camera"
              label="Take a photo"
              about="Of a paper map or the TV"
              disabled={saving}
              onPress={ways[1][2]}
            />
          </View>
        )}
        {!isStart && (
          <View style={styles.ways}>
            {ways.map(([label, about, onPress]) => (
              <View key={label} style={styles.way}>
                <Button
                  label={label}
                  kind={isNext(label) ? 'primary' : 'quiet'}
                  small
                  accessibilityLabel={about}
                  disabled={saving}
                  onPress={onPress}
                />
              </View>
            ))}
          </View>
        )}
        {!photo && !isStart && (
          <AppText variant="small">
            {`"Search web" opens Google with "${words}". Tap a picture to open it, hold it and tap Copy, then come back and tap Paste.`}
          </AppText>
        )}
        {saving && (
          <AppText variant="small" accessibilityLiveRegion="polite">
            One moment.
          </AppText>
        )}
        <Problem text={problem} />
        {!isStart && <Button label="Save" disabled={saving} onPress={save} />}
      </Panel>
      {map && (
        <>
          <HideButton kind="map" record={map} />
          <Button
            label="Delete map"
            kind="quiet"
            disabled={saving}
            accessibilityHint="What its pins stand for stays in the journal."
            onPress={() =>
              run(async () => {
                await journal.remove(map.id);
                offerUndo(`Deleted ${map.name}`, () => journal.restore(map.id));
                // Past the page of the map, which has nothing to show now.
                router.dismissTo({ pathname: '/game/[id]', params: { id: gameId, tab: 'place' } });
              })
            }
          />
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  ways: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  way: { flexGrow: 1, flexBasis: '45%' },
});
