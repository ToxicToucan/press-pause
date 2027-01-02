/** Picks what to hide about something. */

import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { leaveToGame } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { CheckRow } from '@/components/ui/check-row';
import { Chip, Chips } from '@/components/ui/chip';
import { Field } from '@/components/writing/field';
import { FormScreen, Problem, useSave } from '@/components/page/form-screen';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { hideableParts, type HideableKind } from '@/domain/journal/hidden';
import { useJournal } from '@/state/journal-context';
import { useGame, useHidden } from '@/state/records';
import type { SavedHidden } from '@/storage/hidden';

/** With this few, picking them is as quick as a choice before it. */
const few = 3;

type Params = { id: string; kind: HideableKind; record: string };

/** Picks what to hide about one thing. It never shows the hidden words themselves. */
export default function HideScreen() {
  const { id, kind, record } = useLocalSearchParams<Params>();
  const game = useGame(id);
  const saved = useHidden(kind, record);
  const close = () => leaveToGame(id);
  if (!game || saved === undefined || !(kind in hideableParts)) return <Screen />;
  return (
    <FormScreen title={game.title} onCancel={close}>
      <HideForm gameId={id} kind={kind} record={record} saved={saved} onClose={close} />
    </FormScreen>
  );
}

type Props = {
  gameId: string;
  kind: HideableKind;
  record: string;
  saved: SavedHidden | null;
  onClose: () => void;
};

/** Picks what to hide of something, and which name it has meanwhile. Few parts are in sight at once. */
function HideForm({ gameId, kind, record, saved, onClose }: Props) {
  const { hidden } = useJournal();
  const names: [string, string][] = Object.entries(hideableParts[kind]);
  // Hiding the whole thing is the usual reason to come here.
  const all = names.map(([part]) => part);
  const [parts, setParts] = useState(saved?.parts ?? all);
  const [picksParts, setPicksParts] = useState(names.length <= few || parts.length < all.length);
  const [label, setLabel] = useState(saved?.label ?? '');
  const { saving, problem, run, clearProblem } = useSave();
  const save = (next: string[]) =>
    run(async () => {
      await hidden.set(gameId, kind, record, { parts: next, label });
      onClose();
    });
  return (
    <>
      <Panel main label="Hide spoilers">
        <AppText variant="small">
          What you hide stays out of every page, search and recap until you ask to see it.
        </AppText>
        {names.length > few && (
          <Chips accessibilityRole="radiogroup">
            <Chip
              role="radio"
              label="All of it"
              selected={!picksParts}
              onPress={() => {
                setParts(all);
                setPicksParts(false);
              }}
            />
            <Chip
              role="radio"
              label="Only some parts"
              selected={picksParts}
              onPress={() => setPicksParts(true)}
            />
          </Chips>
        )}
        {picksParts && (
          <View>
            {names.map(([part, name]) => (
              <CheckRow
                key={part}
                label={name}
                checked={parts.includes(part)}
                onPress={() =>
                  setParts(parts.includes(part) ? parts.filter((other) => other !== part) : [...parts, part])
                }
              />
            ))}
          </View>
        )}
        <Field
          label="Call it this instead"
          placeholder="The one in the mask"
          autoCapitalize="sentences"
          value={label}
          onChangeText={(text) => {
            setLabel(text);
            clearProblem();
          }}
        />
        <Problem text={problem} />
        <Button
          label="Hide"
          disabled={saving}
          why={parts.length === 0 && 'Pick what to hide first.'}
          onPress={() => save(parts)}
        />
      </Panel>
      {saved && (
        <Button label="Stop hiding anything" kind="quiet" disabled={saving} onPress={() => save([])} />
      )}
      <AppText variant="small">
        Only this one is hidden. If you wrote the same name somewhere else, it still shows there.
      </AppText>
    </>
  );
}
