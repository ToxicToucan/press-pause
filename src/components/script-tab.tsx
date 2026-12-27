import { useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';

import { placeId } from '@/domain/boxes';
import { moveBy } from '@/domain/library';
import { toWords } from '@/domain/markdown';
import {
  clockOf,
  notesOf,
  sayClock,
  scriptKinds,
  secondsOf,
  secondsToSay,
  type Script,
  type ScriptKind,
  type ScriptPart,
} from '@/domain/script';
import { buzz } from '@/state/feel';
import { useJournal, useScript, useScriptChoices } from '@/state/journal-provider';
import { space, useStyles, type Theme } from '@/theme';

import { AppText } from './app-text';
import { Slot } from './arrange';
import { Button } from './button';
import { Problem, useSave } from './form-screen';
import { LinkRow } from './link-row';
import { Menu, type MenuItem } from './menu';
import { useLines } from './page-scroll';
import { Panel } from './panel';
import { StartMark } from './pause-mark';
import { ProgressBar } from './progress-bar';
import { SavedForScript } from './script-notes';
import { useUndo } from './undo';
import { namePart, openPart, openRead, shareScript } from './world-links';

/** The script of a game: its parts, how long it is, and what waits to be used. */
export function ScriptTab({ gameId }: { gameId: string }) {
  const page = useScript(gameId);
  const choices = useScriptChoices();
  if (!page || !choices) return null;
  return (
    <>
      {page.script ? (
        <Parts gameId={gameId} script={page.script} notes={page.notes} choices={choices} />
      ) : (
        <Start gameId={gameId} />
      )}
      <SavedForScript gameId={gameId} page={page} />
      {page.script && <DeleteScript script={page.script} />}
    </>
  );
}

const starts: [ScriptKind, string, string][] = [
  ['review', 'Review', scriptKinds.review.parts.join(', ')],
  ['essay', 'Video essay', 'Hook, Question, three points, Other side, Ending'],
  ['blank', 'Blank', 'One empty part'],
];

function Start({ gameId }: { gameId: string }) {
  const { scripts } = useJournal();
  const { saving, problem, run } = useSave();
  return (
    <Panel main label="Start a script">
      <AppText>What are you making? You can rename, move and remove every part later.</AppText>
      <Problem text={problem} />
      <View>
        {starts.map(([kind, label, about]) => (
          <LinkRow
            key={kind}
            label={label}
            about={about}
            onPress={() => {
              if (!saving) void run(async () => void (await scripts.start(gameId, kind)));
            }}
          />
        ))}
      </View>
    </Panel>
  );
}

function DeleteScript({ script }: { script: Script }) {
  const { scripts } = useJournal();
  const offerUndo = useUndo();
  const { saving, problem, run } = useSave();
  return (
    <>
      <Problem text={problem} />
      <Button
        label="Delete script"
        kind="quiet"
        disabled={saving}
        onPress={() =>
          void run(async () => {
            await scripts.remove(script.id);
            offerUndo('Deleted the script. What you saved for it stays', () => scripts.restore(script.id));
          })
        }
      />
    </>
  );
}

/** Moving a part and taking it out. Both can be undone. */
export function usePartMoves(script: Script | null) {
  const { scripts } = useJournal();
  const offer = useUndo();
  const { problem, run } = useSave();
  const order = script?.parts.map(({ id }) => id) ?? [];
  return {
    problem,
    order,
    move: ({ title }: ScriptPart, next: string[]) => {
      if (next.join() === order.join()) return false;
      const save = () => scripts.orderParts(next);
      save().then(
        () => offer(`Moved ${title}`, () => scripts.orderParts(order)),
        () => offer("That didn't save", save, 'Try again'),
      );
      return true;
    },
    remove: ({ id, title }: ScriptPart) =>
      void run(async () => {
        await scripts.removePart(id);
        offer(`Removed ${title}`, () => scripts.restorePart(id));
      }),
  };
}

type PartsProps = {
  gameId: string;
  script: Script;
  notes: Parameters<typeof notesOf>[0];
  choices: NonNullable<ReturnType<typeof useScriptChoices>>;
};

function Parts({ gameId, script, notes, choices: { speed, length } }: PartsProps) {
  const { parts } = script;
  const { order, move, remove, problem } = usePartMoves(script);
  const [held, setHeld] = useState<ScriptPart | null>(null);
  const partOf = (id: string) => parts.find((part) => part.id === id)!;
  const arranger = useLines(
    order.join(),
    (id, spot) => move(partOf(id), placeId(order, id, spot)),
    (id) => ({ label: 'Remove', onDrop: () => remove(partOf(id)) }),
  );
  const seconds = secondsOf(script, speed);
  const goal = length && length * 60;
  const isEmpty = parts.every(({ text }) => !text.trim());
  const actionsOf = (part: ScriptPart): MenuItem[] => {
    const index = order.indexOf(part.id);
    return [
      { label: 'Rename', onPress: () => namePart(gameId, part.id) },
      ...(index > 0
        ? [{ label: 'Move up', onPress: () => void move(part, moveBy(order, part.id, -1)) }]
        : []),
      ...(index < order.length - 1
        ? [{ label: 'Move down', onPress: () => void move(part, moveBy(order, part.id, 1)) }]
        : []),
      { label: 'Remove', onPress: () => remove(part) },
    ];
  };
  return (
    <Panel
      main
      fills
      label={scriptKinds[script.kind].label}
      note={goal ? `${clockOf(seconds)} of ${clockOf(goal)}` : clockOf(seconds)}>
      {goal && <ProgressBar fraction={Math.min(1, seconds / goal)} />}
      <View style={row.buttons}>
        <View style={row.half}>
          <Button
            label="Listen"
            kind="quiet"
            small
            disabled={isEmpty}
            icon={(color) => <StartMark height={16} color={color} />}
            onPress={() => openRead({ id: gameId, about: 'script', play: 'yes' })}
          />
        </View>
        <View style={row.half}>
          <Button label="Share" kind="quiet" small onPress={() => shareScript(gameId)} />
        </View>
      </View>
      <Problem text={problem} />
      <View>
        {parts.map((part) => (
          <Slot key={part.id} id={part.id} arranger={arranger}>
            <PartRow
              part={part}
              notes={notesOf(notes, part.id).length}
              seconds={secondsToSay(part.text, speed)}
              isHeld={arranger.heldId === part.id}
              actions={actionsOf(part)}
              onOpen={() => openPart(gameId, part.id)}
              onHold={() => {
                buzz('hold');
                arranger.lift(part.id, () => setHeld(part));
              }}
              onMore={() => setHeld(part)}
            />
          </Slot>
        ))}
      </View>
      <Button label="+ Part" kind="quiet" small onPress={() => namePart(gameId)} />
      {held && <Menu title={held.title} onClose={() => setHeld(null)} items={actionsOf(held)} />}
    </Panel>
  );
}

type RowProps = {
  part: ScriptPart;
  notes: number;
  seconds: number;
  isHeld: boolean;
  /** Everything a hold gives, for VoiceOver. */
  actions: MenuItem[];
  onOpen: () => void;
  onHold: () => void;
  onMore: () => void;
};

function PartRow({ part, notes, seconds, isHeld, actions, onOpen, onHold, onMore }: RowProps) {
  const styles = useStyles(makeStyles);
  const { title, text } = part;
  const isEmpty = !text.trim();
  const words = toWords(text).replace(/\s+/g, ' ').trim();
  const toUse = notes > 0 && `${notes} ${notes === 1 ? 'note' : 'notes'} to use`;
  const about = isEmpty ? toUse : words;
  return (
    <Animated.View style={[styles.row, isHeld && styles.held]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[title, isEmpty ? 'Empty' : sayClock(seconds), about].filter(Boolean).join(', ')}
        accessibilityHint="Opens it to write"
        accessibilityActions={actions.map(({ label }) => ({ name: label, label }))}
        onAccessibilityAction={({ nativeEvent }) =>
          actions.find(({ label }) => label === nativeEvent.actionName)?.onPress()
        }
        onPress={onOpen}
        onLongPress={onHold}
        style={({ pressed }) => [styles.open, pressed && styles.pressed]}>
        <View style={styles.words}>
          <AppText numberOfLines={2}>{title}</AppText>
          {about && (
            <AppText variant="small" numberOfLines={2}>
              {about}
            </AppText>
          )}
        </View>
        <AppText variant="small">{isEmpty ? 'Empty' : clockOf(seconds)}</AppText>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`More actions for ${title}`}
        onPress={onMore}
        style={({ pressed }) => [styles.more, pressed && styles.pressed]}>
        <AppText variant="control" tone="textMuted">
          ...
        </AppText>
      </Pressable>
    </Animated.View>
  );
}

const row = StyleSheet.create({
  buttons: { flexDirection: 'row', gap: space.sm },
  half: { flex: 1 },
});

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center' },
    held: { backgroundColor: colors.surface },
    open: {
      flex: 1,
      minHeight: 48,
      paddingVertical: space.xs,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
    },
    words: { flex: 1 },
    more: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
    pressed: { opacity: 0.6 },
  });
