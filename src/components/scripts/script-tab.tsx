/** The Script tab of a game. */

import { useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';

import { placeId } from '@/domain/basics/boxes';
import { moveBy } from '@/domain/games/library';
import { toWords } from '@/domain/writing/markdown';
import {
  clockOf,
  describeOutline,
  mainKinds,
  moreKinds,
  notesOf,
  scriptKinds,
  secondsOf,
  sizeOf,
  sizeOfAll,
  type Script,
  type ScriptPart,
} from '@/domain/writing/script';
import { buzz } from '@/state/haptics';
import { useJournal } from '@/state/journal-context';
import { useScriptChoices } from '@/state/preferences';
import { useScript } from '@/state/records';
import { space, useStyles, type Theme } from '@/theme';
import { AppText } from '@/components/ui/app-text';
import { ArrangeSlot } from '@/components/touch/arrange';
import { Button } from '@/components/ui/button';
import { Chip, SideChips } from '@/components/ui/chip';
import { Problem, useSave } from '@/components/page/form-screen';
import { LinkRow } from '@/components/ui/link-row';
import { Menu, type MenuItem } from '@/components/ui/menu';
import { useReorderLines } from '@/components/page/page-scroll';
import { Panel } from '@/components/page/panel';
import { usePickedFirst } from '@/components/ui/picked-first';
import { ProgressBar } from '@/components/ui/progress-bar';
import { ListenButton } from '@/components/listen/read-aloud';
import { useUndo } from '@/components/ui/undo';
import {
  namePart,
  nameScript,
  openPart,
  openRead,
  shareScript,
  startScript,
} from '@/components/journal/game-routes';

import { SavedForScript } from './script-notes';

/** A script of a game: its parts, how long it is, and what waits to be used. More than one have a row of names. */
export function ScriptTab({ gameId }: { gameId: string }) {
  const page = useScript(gameId);
  const choices = useScriptChoices();
  if (!page || !choices) return null;
  return (
    <>
      {page.script && page.scripts.length > 1 && <Names scripts={page.scripts} open={page.script.id} />}
      {page.script ? (
        // Another script is another list, and nothing held in one may stay held in the next.
        <Parts
          key={page.script.id}
          gameId={gameId}
          script={page.script}
          notes={page.notes}
          choices={choices}
        />
      ) : (
        <StartScript gameId={gameId} />
      )}
      <SavedForScript gameId={gameId} page={page} />
      {page.script && (
        <ScriptButtons gameId={gameId} script={page.script} hasMore={page.scripts.length > 1} />
      )}
    </>
  );
}

/** Goes from one script to another. The one that was open first stays where it is. */
function Names({ scripts, open }: { scripts: Script[]; open: string }) {
  const { scripts: saved } = useJournal();
  const offer = useUndo();
  const inOrder = usePickedFirst([open]);
  const show = (id: string) => {
    saved.open(id).catch(() => offer("That didn't save", () => saved.open(id), 'Try again'));
  };
  return (
    <SideChips accessibilityRole="radiogroup">
      {inOrder(scripts).map(({ id, name }) => (
        <Chip key={id} role="radio" label={name} selected={id === open} onPress={() => show(id)} />
      ))}
    </SideChips>
  );
}

/** What a script can start from. */
export function StartScript({ gameId, onStarted }: { gameId: string; onStarted?: () => void }) {
  const { scripts } = useJournal();
  const { saving, problem, run } = useSave();
  const [showsMore, setShowsMore] = useState(false);
  return (
    <Panel main label="Start a script">
      <AppText>What are you making? You can rename, move and remove every part later.</AppText>
      <Problem text={problem} />
      <View>
        {[...mainKinds, ...(showsMore ? moreKinds : []), 'blank' as const].map((kind) => (
          <LinkRow
            key={kind}
            label={kind === 'blank' ? 'Blank' : scriptKinds[kind].label}
            about={describeOutline(kind)}
            onPress={() => {
              if (saving) return;
              void run(async () => {
                await scripts.start(gameId, kind);
                onStarted?.();
              });
            }}
          />
        ))}
      </View>
      {!showsMore && <Button label="More outlines" kind="quiet" small onPress={() => setShowsMore(true)} />}
    </Panel>
  );
}

type ButtonsProps = { gameId: string; script: Script; hasMore: boolean };

/** Its name only matters once there is another one beside it. */
function ScriptButtons({ gameId, script, hasMore }: ButtonsProps) {
  const { scripts } = useJournal();
  const offerUndo = useUndo();
  const { saving, problem, run } = useSave();
  const said = hasMore ? `Deleted ${script.name}` : 'Deleted the script';
  const remove = (
    <Button
      label="Delete script"
      kind="quiet"
      disabled={saving}
      onPress={() =>
        void run(async () => {
          await scripts.remove(script.id);
          offerUndo(`${said}. What you saved for it stays`, () => scripts.restore(script.id));
        })
      }
    />
  );
  return (
    <>
      <Problem text={problem} />
      <View style={row.buttons}>
        <View style={row.half}>
          <Button label="New script" kind="quiet" onPress={() => startScript(gameId)} />
        </View>
        <View style={row.half}>
          {hasMore ? (
            <Button label="Rename script" kind="quiet" onPress={() => nameScript(gameId, script.id)} />
          ) : (
            remove
          )}
        </View>
      </View>
      {hasMore && remove}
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

/** The parts of a script in their order, with how long each takes to say. */
function Parts({ gameId, script, notes, choices: { speed, length } }: PartsProps) {
  const { parts } = script;
  const { order, move, remove, problem } = usePartMoves(script);
  const [held, setHeld] = useState<ScriptPart | null>(null);
  const partOf = (id: string) => parts.find((part) => part.id === id)!;
  const arranger = useReorderLines(
    order.join(),
    (id, spot) => move(partOf(id), placeId(order, id, spot)),
    (id) => ({ label: 'Remove', onDrop: () => remove(partOf(id)) }),
  );
  const seconds = secondsOf(script, speed);
  const { isPoints } = scriptKinds[script.kind];
  const size = sizeOfAll(script, speed);
  // A script of single points isn't read aloud, so it has no length to reach.
  const goal = !isPoints && length ? length * 60 : null;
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
    <Panel main fills label={script.name} note={goal ? `${size} of ${clockOf(goal)}` : size}>
      {goal && <ProgressBar fraction={Math.min(1, seconds / goal)} />}
      <View style={row.buttons}>
        {!isEmpty && <ListenButton onPress={() => openRead({ id: gameId, about: 'script', play: 'yes' })} />}
        <View style={row.half}>
          <Button label="Share" kind="quiet" small onPress={() => shareScript(gameId)} />
        </View>
      </View>
      <Problem text={problem} />
      <View>
        {parts.map((part) => (
          <ArrangeSlot key={part.id} id={part.id} arranger={arranger}>
            <PartRow
              part={part}
              notes={notesOf(notes, part.id).length}
              size={sizeOf(part.text, script.kind, speed)}
              isHeld={arranger.heldId === part.id}
              actions={actionsOf(part)}
              onOpen={() => openPart(gameId, part.id)}
              onHold={() => {
                buzz('hold');
                arranger.lift(part.id, () => setHeld(part));
              }}
              onMore={() => setHeld(part)}
            />
          </ArrangeSlot>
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
  /** How long it takes to say, or how many points it has. */
  size: { shown: string; said: string };
  isHeld: boolean;
  /** Everything a hold gives, for VoiceOver. */
  actions: MenuItem[];
  onOpen: () => void;
  onHold: () => void;
  onMore: () => void;
};

/** One part of the script: its title and how it begins. */
function PartRow({ part, notes, size, isHeld, actions, onOpen, onHold, onMore }: RowProps) {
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
        accessibilityLabel={[title, isEmpty ? 'Empty' : size.said, about].filter(Boolean).join(', ')}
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
        <AppText variant="small">{isEmpty ? 'Empty' : size.shown}</AppText>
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
