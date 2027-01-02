/** Reads names from a picture of a game's screen and adds the ones the player picks. */

import { useLocalSearchParams } from 'expo-router';
import { useState, type ComponentProps, type PropsWithChildren } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { leavePage } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { CanvasBar } from '@/components/maps/canvas-bar';
import { CheckRow } from '@/components/ui/check-row';
import { Chip, Chips } from '@/components/ui/chip';
import { Field } from '@/components/writing/field';
import { FormScreen, Problem, useSave } from '@/components/page/form-screen';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { ScreenAreas } from '@/components/pictures/screen-areas';
import { ScreenPicture } from '@/components/pictures/screen-picture';
import { useUndo } from '@/components/ui/undo';
import { icons, WayButton } from '@/components/ui/way-button';
import { withSpots } from '@/components/journal/may-help';
import { openTab } from '@/components/journal/game-routes';
import { ValidationError } from '@/domain/basics/errors';
import { groupOf } from '@/domain/journal/note-categories';
import { namesOf } from '@/domain/world/person';
import type { Size } from '@/domain/pictures/picture';
import {
  describeSave,
  listOf,
  toSave,
  type Choice,
  type Choices,
  type Had,
  type ListRow,
} from '@/domain/pictures/screen-list';
import type { Part } from '@/domain/pictures/screen-part';
import {
  isHardToRead,
  joinLooks,
  linesIn,
  namesInParts,
  namesOnScreen,
  type ScreenKind,
  type ScreenLine,
} from '@/domain/pictures/screen-text';
import { useDraft } from '@/state/drafts';
import { useJournal } from '@/state/journal-context';
import { useEntries, useGame, usePeople, usePlaces } from '@/state/records';
import { dropRead, pasteToRead, pickToRead } from '@/state/pictures/photos';
import { canReadScreens, readScreen } from '@/state/pictures/read-screen';
import { space, useTheme } from '@/theme';
import { useScreenInsets } from '@/theme/layout';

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
  /** The boxes the player drew, with what a closer look found in each. None means all of it counts. */
  areas: { box: Part; lines: ScreenLine[] }[];
  /** Set once the player said what to read. Until then the picture is open. */
  isPicked: boolean;
  choices: Choices;
};
/** Build 103 kept one part, and showed the list at once. */
type Kept = Omit<Reading, 'areas' | 'isPicked'> &
  Partial<Reading> & { part?: Reading['areas'][number] | null };
/** Turns a saved draft into what the page works with. Older drafts had one part instead of several. */
const asReading = ({ part, ...kept }: Kept): Reading => ({
  ...kept,
  areas: kept.areas ?? (part ? [part] : []),
  // A pasted picture isn't kept, and without it there is nothing to draw on.
  isPicked: kept.address === null || (kept.isPicked ?? true),
});

/**
 * Reads a list from a picture of the game's screen, such as items. This part waits for what is needed
 * first.
 */
export default function FromPictureScreen() {
  const params = useLocalSearchParams<{ id: string; kind?: string }>();
  const { id } = params;
  const kind = isKind(params.kind) ? params.kind : 'item';
  const game = useGame(id);
  const had = useHad(id, kind);
  const draft = useDraft<Kept>(`from-picture/${id}/${kind}`);
  if (!game || !had || draft.saved === undefined) return <Screen />;
  return (
    <FromPictureForm
      {...{ id, kind, had, draft }}
      title={game.title}
      start={draft.saved && asReading(draft.saved)}
    />
  );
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
  draft: ReturnType<typeof useDraft<Kept>>;
};

/**
 * The steps, one after the other: pick a picture, draw boxes around what to read, check the names, and
 * save.
 */
function FromPictureForm({ id, kind, title, had, start, draft }: FormProps) {
  const journal = useJournal();
  const { screenNames } = journal;
  const offerUndo = useUndo();
  const { one, many } = kinds[kind];
  const [reading, setReading] = useState(start);
  const [isBusy, setIsBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [isPicking, setIsPicking] = useState(false);
  const [boxes, setBoxes] = useState<Part[]>(() => start?.areas.map(({ box }) => box) ?? []);
  const [showOthers, setShowOthers] = useState(false);
  const { saving, problem, run, clearProblem } = useSave();

  // Changes what was read, and writes it down so that closing the app loses nothing.
  function keep(next: Reading) {
    setReading(next);
    clearProblem();
    // A pasted picture is a lot to write down with every tap.
    void draft.keep({ ...next, address: next.address?.startsWith('data:') ? null : next.address });
  }

  // Reading takes a while and can fail, so it goes one at a time, with a message when it didn't work.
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
      keep({ address, size, lines, areas: [], isPicked: false, choices: {} });
      setBoxes([]);
    });

  /** Looks closer at each box, one after the other, and then shows the list. */
  const readBoxes = () =>
    attempt(async () => {
      if (!reading?.address) return;
      const areas: Reading['areas'] = [];
      for (const box of boxes) {
        const done = reading.areas.find((area) => area.box === box);
        if (done) areas.push(done);
        else {
          const { lines } = await readScreen(reading.address, box);
          // The closer look comes on top of what the first one found there.
          areas.push({ box, lines: joinLooks([linesIn(reading.lines, box), lines]) });
        }
      }
      setIsPicking(false);
      keep({ ...reading, areas, isPicked: true });
    });

  function startOver() {
    if (reading?.address) dropRead(reading.address);
    setReading(null);
    setBoxes([]);
    setIsPicking(false);
    setFailed(null);
    void draft.clear();
  }

  const leave = () => leavePage(() => openTab(id, kind));
  function cancel() {
    if (reading?.address) dropRead(reading.address);
    void draft.clear();
    leave();
  }

  // Step one: nothing was read yet.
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

  // Step two: the picture is there, and the player says which parts of it count.
  const { address, size, areas, choices } = reading;
  if (address && (isPicking || !reading.isPicked)) {
    const back = () => {
      if (!reading.isPicked) return startOver();
      setBoxes(areas.map(({ box }) => box));
      setFailed(null);
      setIsPicking(false);
    };
    const count = boxes.length;
    return (
      <AreasPage
        onBack={back}
        failed={failed}
        words={
          isBusy
            ? 'Reading...'
            : count > 0
              ? 'Only the boxes are read. Drag one to move it, or a corner to change its size. Two fingers zoom in.'
              : reading.lines.length === 0
                ? 'No words were found. A box around them can help, because it is read from closer.'
                : 'The marked words were found. To read only some of them, or one that was missed, draw boxes around them. Two fingers zoom in.'
        }
        clear={count > 0 && !isBusy ? () => setBoxes([]) : null}
        read={{
          label: count === 0 ? 'Use all of it' : count === 1 ? 'Read 1 box' : `Read ${count} boxes`,
          disabled: isBusy,
          onPress: () => void readBoxes(),
        }}>
        <ScreenAreas
          address={address}
          size={size}
          lines={reading.lines}
          parts={boxes}
          onChange={(next) => !isBusy && setBoxes(next)}
        />
      </AreasPage>
    );
  }

  // Step three: the names that were found, next to those the game has already.
  const isInBox = (line: ScreenLine) => areas.some(({ box }) => linesIn([line], box).length > 0);
  const names =
    areas.length > 0
      ? namesInParts(
          areas.map(({ lines }) => lines),
          reading.lines.filter((line) => !isInBox(line)),
          kind,
        )
      : namesOnScreen(reading.lines, kind);
  const list = listOf(names, had, choices);
  const saves = toSave(list);
  const label = describeSave(saves);
  const choose = (key: string, choice: Choice) =>
    keep({ ...reading, choices: { ...choices, [key]: { ...choices[key], ...choice } } });
  const save = () =>
    run(async () => {
      // The names and the end of the draft are saved in one go, so neither can happen without the other.
      const done = await draft.save((key) => screenNames.save(id, kind, { ...saves, draft: key }));
      if (address) dropRead(address);
      const added = saves.names.length;
      const changed = saves.amounts.length;
      const say = (count: number) => `${count} ${count === 1 ? one : many}`;
      const message = [
        added > 0 && `Added ${say(added)}`,
        changed > 0 && `Changed ${added > 0 ? changed : say(changed)}`,
      ]
        .filter(Boolean)
        .join('. ');
      offerUndo(await withSpots(message, journal, id, done.added), () => screenNames.undo(done));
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
      save={{
        problem,
        disabled: saving,
        why: !label && 'Nothing is ticked yet.',
        onPress: () => void save(),
      }}>
      <Panel label="Your picture">
        {address && <ScreenPicture address={address} size={size} parts={areas.map(({ box }) => box)} />}
        {isHardToRead(names) && (
          <AppText>Much of it was hard to read. A closer picture from straight ahead works better.</AppText>
        )}
        <View style={styles.buttons}>
          {address && (
            <View style={styles.button}>
              <Button small kind="quiet" label="Choose what to read" onPress={() => setIsPicking(true)} />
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
            style={({ pressed }) => [styles.fold, pressed && { opacity: 0.6 }]}>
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

/** The picture over the whole page, with what to do under it. */
function AreasPage(
  props: PropsWithChildren<{
    words: string;
    failed: string | null;
    /** Null while there are no boxes. The button stays, or the picture would move under the finger. */
    clear: (() => void) | null;
    read: ComponentProps<typeof Button>;
    onBack: () => void;
  }>,
) {
  const { words, failed, clear, read, onBack, children } = props;
  const { colors } = useTheme();
  const insets = useScreenInsets();
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: colors.background,
        paddingLeft: insets.left,
        paddingRight: insets.right,
        paddingBottom: Math.max(insets.bottom, space.md),
      }}>
      <CanvasBar title={<AppText variant="cardTitle">What to read</AppText>} onBack={onBack}>
        <Button small kind="quiet" label="Remove boxes" disabled={!clear} onPress={() => clear?.()} />
      </CanvasBar>
      {children}
      <View style={styles.under}>
        <AppText variant="small" tone="text" accessibilityLiveRegion="polite">
          {words}
        </AppText>
        <Problem text={failed} />
        <Button {...read} />
      </View>
    </View>
  );
}

/** Asks whether a name is one the player has already, spelled a little differently. */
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
  under: { gap: space.sm, paddingHorizontal: space.md },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  button: { flexGrow: 1 },
  fold: { minHeight: 44, justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  words: { flex: 1 },
  still: { minHeight: 48, justifyContent: 'center', paddingVertical: space.xs },
  pen: { width: 44, height: 44, alignItems: 'flex-end', justifyContent: 'center' },
  edit: { gap: space.sm, paddingVertical: space.sm },
});
