/** Dresses the pixel player. */

import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Chip, SideChips } from '@/components/ui/chip';
import { Field } from '@/components/writing/field';
import { FormScreen, Problem, useSave } from '@/components/page/form-screen';
import { Panel } from '@/components/page/panel';
import { PlayerPicture } from '@/components/player/player-picture';
import { mainTabs } from '@/config/main-tabs';
import {
  bodyColors,
  clothColors,
  clothesParts,
  countFinished,
  hairColors,
  hairParts,
  hatParts,
  heldParts,
  isOpenAt,
  levelFor,
  outfitParts,
  surpriseLook,
  type Look,
} from '@/domain/app/player';
import { buzz } from '@/state/haptics';
import { useJournal } from '@/state/journal-context';
import { useProfileName } from '@/state/preferences';
import { usePlayerRecord } from '@/state/records';
import { borderWidth, space, useStyles, type Theme } from '@/theme';

type Option = { id: string; name: string; level?: number };
type Part = {
  name: string;
  options?: { key: keyof Look; list: readonly Option[] };
  colors?: { key: 'body' | 'hairColor' | 'color'; list: readonly { name: string; color: string }[] };
};
const parts: readonly Part[] = [
  { name: 'Outfit', options: { key: 'outfit', list: outfitParts } },
  { name: 'Body', colors: { key: 'body', list: bodyColors } },
  {
    name: 'Hair',
    options: { key: 'hair', list: hairParts },
    colors: { key: 'hairColor', list: hairColors },
  },
  { name: 'Hat', options: { key: 'hat', list: hatParts }, colors: { key: 'color', list: clothColors } },
  {
    name: 'Clothes',
    options: { key: 'clothes', list: clothesParts },
    colors: { key: 'color', list: clothColors },
  },
  { name: 'Hand', options: { key: 'held', list: heldParts } },
];

/** Dresses the pixel player. This waits for the saved look, and the form does the rest. */
export default function PlayerLookScreen() {
  const record = usePlayerRecord();
  const name = useProfileName();
  if (!record || name === undefined) return null;
  return (
    <LookForm saved={record.look} savedName={name} level={levelFor(countFinished(record.finished)).level} />
  );
}

/** The form itself, with the player above it. What a level doesn't allow yet shows which level does. */
function LookForm({ saved, savedName, level }: { saved: Look; savedName: string; level: number }) {
  const styles = useStyles(makeStyles);
  const { settings } = useJournal();
  const { saving, problem, run } = useSave();
  const [look, setLook] = useState(saved);
  const [name, setName] = useState(savedName);
  const [part, setPart] = useState(parts[0]);
  const close = () => leavePage('/player');
  const save = () =>
    run(async () => {
      await settings.set('playerLook', JSON.stringify(look));
      if (name.trim() !== savedName) await settings.set('profileName', name.trim());
      close();
    });
  /** A hat or clothes can't be seen under a whole outfit, so picking one takes that off. */
  const withPart = (key: keyof Look, value: string | number): Look => ({
    ...look,
    ...((key === 'hat' || key === 'clothes' || key === 'color') && { outfit: 'none' as const }),
    [key]: value,
  });
  const pick = (next: Look) => {
    buzz('pick');
    setLook(next);
  };
  const { options, colors } = part;

  return (
    <FormScreen
      title={mainTabs.player}
      onCancel={close}
      save={{ problem, disabled: saving, onPress: () => void save() }}>
      <View style={styles.top}>
        <PlayerPicture look={look} dot={7 / 3} />
        <View style={styles.buttons}>
          <Button label="Save" disabled={saving} onPress={() => void save()} />
          <Button label="Surprise me" kind="quiet" onPress={() => setLook(surpriseLook(level))} />
          <Problem text={problem} />
        </View>
      </View>
      <Panel label="Name" fills={false}>
        <Field
          label="Your name"
          value={name}
          onChangeText={setName}
          mic={false}
          maxLength={40}
          autoCapitalize="words"
          autoComplete="off"
        />
      </Panel>
      <Panel main label="Look" fills={false}>
        <SideChips accessibilityRole="radiogroup">
          {parts.map((one) => (
            <Chip
              key={one.name}
              role="radio"
              label={one.name}
              selected={one === part}
              onPress={() => setPart(one)}
            />
          ))}
        </SideChips>
        {options && (
          <View accessibilityRole="radiogroup" style={styles.row}>
            {options.list.map((option) => {
              const isOpen = isOpenAt(option, level);
              const isPicked = look[options.key] === option.id;
              const next = withPart(options.key, option.id);
              return (
                <Pressable
                  key={option.id}
                  accessibilityRole="radio"
                  accessibilityLabel={
                    isOpen ? option.name : `${option.name}, comes with level ${option.level}`
                  }
                  accessibilityState={{ checked: isPicked, disabled: !isOpen }}
                  aria-checked={isPicked}
                  disabled={!isOpen}
                  onPress={() => pick(next)}
                  style={[styles.tile, isPicked && styles.picked]}>
                  <View style={!isOpen && styles.locked}>
                    <PlayerPicture look={next} dot={4 / 3} />
                  </View>
                  <AppText variant="small" tone={isPicked ? 'text' : undefined} style={styles.name}>
                    {isOpen ? option.name : `Level ${option.level}`}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        )}
        {colors && (
          <View accessibilityRole="radiogroup" style={styles.row}>
            {colors.list.map(({ name, color }, index) => {
              const isPicked = look[colors.key] === index;
              return (
                <Pressable
                  key={name}
                  accessibilityRole="radio"
                  accessibilityLabel={name}
                  accessibilityState={{ checked: isPicked }}
                  aria-checked={isPicked}
                  onPress={() => pick(withPart(colors.key, index))}
                  style={[styles.color, isPicked && styles.pickedColor]}>
                  <View style={[styles.paint, { backgroundColor: color }]} />
                </Pressable>
              );
            })}
          </View>
        )}
      </Panel>
    </FormScreen>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    top: { flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingHorizontal: space.sm },
    buttons: { flex: 1, gap: space.md },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    tile: {
      width: '23%',
      minWidth: 62,
      maxWidth: 110,
      alignItems: 'center',
      paddingVertical: 6,
      borderWidth,
      borderColor: colors.panelLine,
      backgroundColor: colors.box,
    },
    picked: { borderColor: colors.accent, borderWidth: borderWidth + 1, paddingVertical: 5 },
    locked: { opacity: 0.35 },
    name: { textAlign: 'center' },
    // As large as a finger, with the line around the picked one apart from its color.
    color: { width: 44, height: 44, padding: 4, borderWidth: 3, borderColor: 'transparent' },
    pickedColor: { borderColor: colors.accent },
    paint: { flex: 1, borderWidth, borderColor: colors.line },
  });
