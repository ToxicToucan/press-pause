/** The form for words on a map. */

import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { leavePage } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/writing/field';
import { FormScreen, Problem, useSave } from '@/components/page/form-screen';
import { HiddenGate } from '@/components/journal/spoilers';
import { useGround } from '@/components/maps/map-view';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { openMap } from '@/components/journal/game-routes';
import { gridOn } from '@/domain/maps/canvas';
import { readSpot, type GameMap, type Spot } from '@/domain/maps/map';
import { doorAt, labelAt, longestLabel, withLabel, withNeeds } from '@/domain/maps/map-words';
import { useDraft } from '@/state/drafts';
import { useJournal } from '@/state/journal-context';
import { useGame, useMaps, useRevealed } from '@/state/records';

type Params = { id: string; map: string; at?: string; door?: string };

/** Words on a map: a label at a spot, or what the door there needs. */
export default function MapTextScreen() {
  const { id, map: mapId, at, door } = useLocalSearchParams<Params>();
  const game = useGame(id);
  const maps = useMaps(id);
  const saved = maps?.find((item) => item.id === mapId);
  const revealed = useRevealed('map', saved);
  const { record: map } = revealed;
  const draft = useDraft<string>(`map-text/${mapId}/${door ? 'door' : 'label'}/${at}`);
  const { size } = useGround(map?.pictureId || null, map?.canvas);
  const spot = readSpot(at);
  const close = () => {
    void draft.clear();
    leavePage(() => (map ? openMap(id, mapId) : router.replace({ pathname: '/game/[id]', params: { id } })));
  };
  if (!game || !maps || draft.saved === undefined || (saved && !map)) return <Screen />;
  if (saved && saved.hidden.length > 0 && !revealed.isOpen) {
    return <HiddenGate title={game.title} kind="map" record={saved} revealed={revealed} onCancel={close} />;
  }
  // The squares depend on the size of the picture.
  if (map && !map.drawing && size === undefined) return <Screen />;
  const isMissing = !map || !spot || (door && !doorAt(map.drawing, spot)) || (!map.drawing && !size);
  return (
    <FormScreen title={map?.name ?? game.title} onCancel={close}>
      {isMissing ? (
        <AppText variant="screenTitle">This isn&apos;t on the map anymore</AppText>
      ) : (
        <MapTextForm
          map={{ ...map, drawing: map.drawing ?? { ...gridOn(size!, map.canvas), shapes: [] } }}
          spot={spot}
          isDoor={Boolean(door)}
          draft={draft.saved}
          onDraft={draft.keep}
          onClose={close}
        />
      )}
    </FormScreen>
  );
}

type Props = {
  map: GameMap & { drawing: NonNullable<GameMap['drawing']> };
  spot: Spot;
  isDoor: boolean;
  draft: string | null;
  onDraft: (text: string) => void;
  onClose: () => void;
};

/** Words on the map, or what a door needs to open. */
function MapTextForm({ map: { id, drawing }, spot, isDoor, draft, onDraft, onClose }: Props) {
  const { maps } = useJournal();
  const { saving, problem, run, clearProblem } = useSave();
  const before = (isDoor ? doorAt(drawing, spot)?.needs : labelAt(drawing, spot)?.text) ?? '';
  const [text, setText] = useState(draft ?? before);
  const save = () =>
    run(async () => {
      await maps.draw(id, (isDoor ? withNeeds : withLabel)(drawing, spot, text));
      onClose();
    });
  return (
    <Panel main label={isDoor ? 'Door' : 'Text on the map'}>
      <Field
        label={isDoor ? 'What does it need?' : 'What should it say?'}
        placeholder={isDoor ? 'Dragon key' : 'Boss here'}
        autoFocus={before === ''}
        autoCorrect
        autoCapitalize="sentences"
        maxLength={isDoor ? undefined : longestLabel}
        returnKeyType="done"
        value={text}
        onChangeText={(next) => {
          setText(next);
          clearProblem();
          onDraft(next);
        }}
        onSubmitEditing={() => void save()}
      />
      {isDoor && <AppText variant="small">The door shows under Come back to until it&apos;s open.</AppText>}
      <Problem text={problem} />
      <Button
        label="Save"
        disabled={saving}
        why={!before && !text.trim() && 'Write something first.'}
        onPress={() => void save()}
      />
    </Panel>
  );
}
