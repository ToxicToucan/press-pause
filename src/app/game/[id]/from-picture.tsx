import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { CheckRow } from '@/components/check-row';
import { Chip, Chips } from '@/components/chip';
import { Field } from '@/components/field';
import { FormScreen, Problem, useSave } from '@/components/form-screen';
import { Panel } from '@/components/panel';
import { Screen } from '@/components/screen';
import { ScreenPicture } from '@/components/screen-picture';
import { useUndo } from '@/components/undo';
import { icons, WayButton } from '@/components/way-button';
import { backTo, openTab } from '@/components/world-links';
import { ValidationError } from '@/domain/errors';
import { groupOf } from '@/domain/finds';
import { namesOf } from '@/domain/person';
import type { Size } from '@/domain/picture';
import {
  describeSave,
  listOf,
  toSave,
  type Choice,
  type Choices,
  type Had,
  type ListRow,
} from '@/domain/screen-list';
import type { Part } from '@/domain/screen-part';
import {
  isHardToRead,
  joinLooks,
  linesIn,
  namesOnScreen,
  type ScreenKind,
  type ScreenLine,
} from '@/domain/screen-text';
import { useDraft } from '@/state/drafts';
import { useEntries, useGame, useJournal, usePeople, usePlaces } from '@/state/journal-provider';
import { dropRead, pasteToRead, pickToRead } from '@/state/photos';
import { canReadScreens, readScreen } from '@/state/read-screen';
import { space, useTheme } from '@/theme';

const kinds: Record<ScreenKind, { one: string; many: string; about: string }> = {
  item: {
    one: 'item',
    many: 'items',
    about: 'Show the app your item screen. It reads the names and amounts,',
  },
  power: {
    one: 'power',
    many: 'powers',
    about: 'Show the app a screen with your powers or skills. It reads the names,',
  },
  person: {
    one: 'character',
    many: 'characters',
    about: 'Show the app a screen with your party or a list of characters. It reads the names,',
  },
  place: {
    one: 'place',
    many: 'places',
    about: 'Show the app a screen with a list of places. It reads the names,',
  },
};
const isKind = (kind: string | undefined): kind is ScreenKind => kind !== undefined && kind in kinds;

/** What was read and what the player changed since, so a closed app loses none of it. */
type Reading = {
  /** Null when the picture was pasted before the app closed. The words are still here then. */
  address: string | null;
  size: Size;
  lines: ScreenLine[];
  part: { box: Part; lines: ScreenLine[] } | null;
  choices: Choices;
};

export default function FromPictureScreen() {
  const params = useLocalSearchParams<{ id: string; kind?: string }>();
  const { id } = params;
  const kind = isKind(params.kind) ? params.kind : 'item';
  const game = useGame(id);
  const had = useHad(id, kind);
  const draft = useDraft<Reading>(`from-picture/${id}/${kind}`);
  if (!game || !had || draft.saved === undefined) return <Screen />;
  return <FromPictureForm {...{ id, kind, had, draft }} title={game.title} start={draft.saved} />;
}

/** What the journal has of that kind. Something with a hidden name would be told apart by it, so it stays out. */
function useHad(id: string, kind: ScreenKind): Had[] | null {
  const entries = useEntries(id);
  const people = usePeople(id);
  const places = usePlaces(id);
  if (!entries || !people || !places) return null;
  if (kind === 'person') {
    return people
      .filter(({ hidden }) => !hidden.includes('name'))
      .map((person) => ({ id: person.id, names: namesOf(person), amount: null }));
  }
  if (kind === 'place') {
    return places
      .filter(({ hidden }) => !hidden.includes('name'))
      .map(({ id: place, name }) => ({ id: place, names: [name], amount: null }));
  }
  return entries
    .filter((entry) => groupOf(entry) === kind && !entry.hidden.includes('text'))
    .map((entry) => ({ id: entry.id, names: [entry.text], amount: entry.counter.count }));
}

type FormProps = {
  id: string;
  kind: ScreenKind;
  title: string;
  had: Had[];
  start: Reading | null;
  draft: ReturnType<typeof useDraft<Reading>>;
};

function FromPictureForm({ id, kind, title, had, start, draft }: FormProps) {
  const { screenNames } = useJournal();
  const offerUndo = useUndo();
  const { one, many } = kinds[kind];
  const [reading, setReading] = useState(start);
  const [isBusy, setIsBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [isPicking, setIsPicking] = useState(false);
  const [showOthers, setShowOthers] = useState(false);
  const { saving, problem, run, clearProblem } = useSave();

  function keep(next: Reading) {
    setReading(next);
    clearProblem();
    // A pasted picture is a lot to write down with every tap.
    void draft.keep({ ...next, address: next.address?.startsWith('data:') ? null : next.address });
  }

  async function attempt(read: () => Promise<void>) {
    if (isBusy) return;
    setIsBusy(true);
    setFailed(null);
    try {
      await read();
    } catch (error) {
      setFailed(
        error instanceof ValidationError ? error.message : 'That picture can’t be read. Try another one.',
      );
    } finally {
      setIsBusy(false);
    }
  }

  const begin = (pick: () => Promise<string | null>) =>
    attempt(async () => {
      const address = await pick();
      if (!address) return;
      const { lines, ...size } = await readScreen(address);
      if (reading?.address) dropRead(reading.address);
      keep({ address, size, lines, part: null, choices: {} });
    });

  const readPart = (box: Part) =>
    attempt(async () => {
      if (!reading?.address) return;
      const { lines } = await readScreen(reading.address, box);
      setIsPicking(false);
      // The closer look comes on top of what the first one found there.
      keep({ ...reading, part: { box, lines: joinLooks([linesIn(reading.lines, box), lines]) } });
    });

  function startOver() {
    if (reading?.address) dropRead(reading.address);
    setReading(null);
    setIsPicking(false);
    setFailed(null);
    void draft.clear();
  }

  const leave = () => backTo(() => openTab(id, kind));
  function cancel() {
    if (reading?.address) dropRead(reading.address);
    void draft.clear();
    leave();
  }

  if (!reading) {
    return (
      <FormScreen title={title} onCancel={cancel}>
        <Panel main label={`Add ${many} from a picture`}>
          <AppText>{`${kinds[kind].about} and you check the list before anything is saved.`}</AppText>
          {canReadScreens ? (
            <>
              <WayButton
                icon="camera"
                label="Take a photo"
                about="Of your TV, monitor or handheld"
                isMain
                disabled={isBusy}
                onPress={() => void begin(() => pickToRead('camera'))}
              />
              <WayButton
                icon="photo"
                label="Choose"
                about="A screenshot reads best"
                disabled={isBusy}
                onPress={() => void begin(() => pickToRead('library'))}
              />
              <WayButton
                icon="paste"
                label="Paste"
                about="A picture you copied"
                disabled={isBusy}
                onPress={() => void begin(pasteToRead)}
              />
              {isBusy && <AppText accessibilityLiveRegion="polite">Reading the picture...</AppText>}
              <Problem text={failed} />
              <AppText variant="small">
                Your iPhone reads it by itself. The picture isn’t sent anywhere.
              </AppText>
            </>
          ) : (
            <AppText tone="textMuted">This build of the app can’t read pictures.</AppText>
          )}
        </Panel>
      </FormScreen>
    );
  }

  const { address, size, part, choices } = reading;
  if (isPicking && address) {
    return (
      <FormScreen title={title} onCancel={() => setIsPicking(false)}>
        <Panel main label="Read only a part">
          <AppText>
            {isBusy
              ? 'Reading that part...'
              : `Drag a box around the ${many} you want. Lift your finger to read it.`}
          </AppText>
          <ScreenPicture address={address} size={size} part={null} onPart={(box) => void readPart(box)} />
          <Problem text={failed} />
        </Panel>
      </FormScreen>
    );
  }

  const names = namesOnScreen(part?.lines ?? reading.lines, kind);
  const list = listOf(names, had, choices);
  const saves = toSave(list);
  const label = describeSave(saves);
  const choose = (key: string, choice: Choice) =>
    keep({ ...reading, choices: { ...choices, [key]: { ...choices[key], ...choice } } });
  const save = () =>
    run(async () => {
      const done = await draft.save((key) => screenNames.save(id, kind, { ...saves, draft: key }));
      if (address) dropRead(address);
      const added = saves.names.length;
      const changed = saves.amounts.length;
      const say = (count: number) => `${count} ${count === 1 ? one : many}`;
      offerUndo(
        [added > 0 && `Added ${say(added)}`, changed > 0 && `Changed ${added > 0 ? changed : say(changed)}`]
          .filter(Boolean)
          .join('. '),
        () => screenNames.undo(done),
      );
      leave();
    });
  const row = (item: ListRow) => (
    <NameRow key={item.key} row={item} kind={kind} onChoose={(choice) => choose(item.key, choice)} />
  );
  const isEmpty = list.ask.length + list.fresh.length + list.known.length === 0;

  return (
    <FormScreen
      title={title}
      onCancel={cancel}
      save={{ problem, disabled: saving || !label, onPress: () => void save() }}>
      <Panel label="Your picture">
        {address && <ScreenPicture address={address} size={size} part={part?.box ?? null} />}
        {isHardToRead(names) && (
          <AppText>Much of it was hard to read. A closer picture from straight ahead works better.</AppText>
        )}
        <View style={styles.buttons}>
          {address && (
            <View style={styles.button}>
              <Button
                small
                kind="quiet"
                label={part ? 'Whole picture' : 'Read only a part'}
                onPress={() => (part ? keep({ ...reading, part: null }) : setIsPicking(true))}
              />
            </View>
          )}
          <View style={styles.button}>
            <Button small kind="quiet" label="Another picture" onPress={startOver} />
          </View>
        </View>
      </Panel>

      {list.ask.length > 0 && (
        <Panel label="Is this the same one?" note={String(list.ask.length)}>
          {list.ask.map((item) => (
            <SameOrNot key={item.key} row={item} onAnswer={(answer) => choose(item.key, { answer })} />
          ))}
        </Panel>
      )}
      {list.fresh.length > 0 && (
        <Panel main label={`New ${many}`} note={String(list.fresh.length)}>
          <View>{list.fresh.map(row)}</View>
        </Panel>
      )}
      {list.known.length > 0 && (
        <Panel label="You already have" note={String(list.known.length)}>
          <View>{list.known.map(row)}</View>
        </Panel>
      )}
      {isEmpty && (
        <AppText>
          {list.others.length > 0
            ? `Nothing here looks like the name of a${/^[aeiou]/.test(one) ? 'n' : ''} ${one}. You can still pick from the other words.`
            : 'No words found. Try a closer picture from straight ahead.'}
        </AppText>
      )}
      {list.others.length > 0 && (
        <View>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: showOthers }}
            onPress={() => setShowOthers(!showOthers)}
            style={styles.fold}>
            <AppText tone="link">
              {showOthers
                ? 'Hide the other words'
                : `Show ${list.others.length} other ${list.others.length === 1 ? 'word' : 'words'} on the screen`}
            </AppText>
          </Pressable>
          {showOthers &&
            list.others.map(({ key, name }) => (
              <CheckRow
                key={key}
                label={name}
                checked={false}
                onPress={() => choose(key, { ticked: true })}
              />
            ))}
        </View>
      )}
      {saves.waiting > 0 && (
        <AppText variant="small" tone="text">
          {saves.waiting === 1
            ? 'One name still needs your answer. Without it, it isn’t added.'
            : `${saves.waiting} names still need your answer. Without it, they aren’t added.`}
        </AppText>
      )}
      <Problem text={problem} />
      <Button label={label ?? 'Nothing to add'} disabled={saving || !label} onPress={() => void save()} />
    </FormScreen>
  );
}

function SameOrNot({ row, onAnswer }: { row: ListRow; onAnswer: (answer: 'same' | 'new') => void }) {
  const { name, amount, had, change, answer } = row;
  return (
    <View style={{ gap: space.sm }}>
      <AppText>{amount === null ? name : `${name} ×${amount}`}</AppText>
      <AppText variant="small">
        {`You already have “${had?.names[0]}”.`}
        {answer === 'same' && change !== null && ` ${amountChange(row)}`}
      </AppText>
      <Chips accessibilityRole="radiogroup" accessibilityLabel={`Is ${name} the same one?`}>
        <Chip role="radio" label="Same one" selected={answer === 'same'} onPress={() => onAnswer('same')} />
        <Chip role="radio" label="Add as new" selected={answer === 'new'} onPress={() => onAnswer('new')} />
      </Chips>
    </View>
  );
}

const amountChange = ({ had, change }: ListRow) =>
  had?.amount == null ? `Write down that there are ${change}.` : `Change ${had.amount} to ${change}.`;

/** One name, with a box to tick and a pen that opens it for changes. */
function NameRow(props: { row: ListRow; kind: ScreenKind; onChoose: (choice: Choice) => void }) {
  const { row, kind, onChoose } = props;
  const { colors } = useTheme();
  const [typed, setTyped] = useState<{ name: string; amount: string } | null>(null);
  const { name, amount, had, change, hint, isTicked } = row;

  if (typed) {
    // The amount can be cleared, and anything but a number is no amount.
    const count = /^\d{1,9}$/.test(typed.amount.trim()) ? Number(typed.amount) : null;
    const isWrong = !typed.name.trim() || (typed.amount.trim() !== '' && count === null);
    return (
      <View style={styles.edit}>
        <Field
          label="Name"
          autoFocus
          autoCorrect={false}
          autoCapitalize="words"
          value={typed.name}
          onChangeText={(text) => setTyped({ ...typed, name: text })}
        />
        {kind === 'item' && (
          <Field
            label="How many"
            placeholder="Leave it empty if it doesn't matter"
            keyboardType="number-pad"
            value={typed.amount}
            onChangeText={(text) => setTyped({ ...typed, amount: text })}
          />
        )}
        <Button
          small
          kind="outline"
          label="Done"
          disabled={isWrong}
          onPress={() => {
            setTyped(null);
            onChoose({ name: typed.name.trim(), amount: count, ticked: true });
          }}
        />
      </View>
    );
  }

  const about = [had && (change === null ? 'Nothing changes' : amountChange(row)), hint]
    .filter(Boolean)
    .join(' · ');
  const label = amount === null ? name : `${name} ×${amount}`;
  return (
    <View style={styles.row}>
      <View style={styles.words}>
        {had && change === null ? (
          <View style={styles.still}>
            <AppText tone="textMuted">{label}</AppText>
            <AppText variant="small">{about}</AppText>
          </View>
        ) : (
          <CheckRow
            label={label}
            about={about || undefined}
            checked={isTicked}
            onPress={() => onChoose({ ticked: !isTicked })}
          />
        )}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Change ${name}`}
        onPress={() => setTyped({ name, amount: amount === null ? '' : String(amount) })}
        style={({ pressed }) => [styles.pen, pressed && { opacity: 0.6 }]}>
        <Svg width={18} height={16} viewBox="0 0 11 10">
          <Path fill={colors.textMuted} d={icons.pen} />
        </Svg>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  button: { flexGrow: 1 },
  fold: { minHeight: 44, justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  words: { flex: 1 },
  still: { minHeight: 48, justifyContent: 'center', paddingVertical: space.xs },
  pen: { width: 44, height: 44, alignItems: 'flex-end', justifyContent: 'center' },
  edit: { gap: space.sm, paddingVertical: space.sm },
});
