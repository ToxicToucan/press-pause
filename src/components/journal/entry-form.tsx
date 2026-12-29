import { getStringAsync } from 'expo-clipboard';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View, type TextInputInstance } from 'react-native';

import {
  noCounter,
  parseCount,
  parseReminder,
  parseStep,
  parseTarget,
  type Counter,
  type TypedReminder,
} from '@/domain/journal/counter';
import { clueKinds, stages, type ClueKind } from '@/domain/journal/clues';
import {
  blankEntry,
  discoveryTypes,
  type DiscoveryType,
  entryKinds,
  type Entry,
  type EntryDetails,
  type EntryKind,
} from '@/domain/journal/entry';
import { findGroupIds, groupOfType, isFindGroup, saysMore } from '@/domain/journal/finds';
import { placeId as placeLine } from '@/domain/basics/boxes';
import { moveBy } from '@/domain/games/library';
import { titleOf } from '@/domain/writing/markdown';
import { placePath, placeTree } from '@/domain/world/place';
import type { OwnTab } from '@/domain/games/own-tab';
import { stepsFrom } from '@/domain/journal/step-list';
import { useEntries, useOwnTabs, usePeople, usePlaces } from '@/state/journal-provider';
import { buzz } from '@/state/feel';
import { play } from '@/state/sounds';
import { space, useTheme } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Chip, Chips } from '@/components/ui/chip';
import { categoriesFor, CategoryChips } from './category-chips';
import { Choices } from '@/components/ui/choices';
import type { WriteParams } from './entries';
import { Field } from '@/components/writing/field';
import { HideButton } from './hidden';
import { FormScreen, Problem, SaveBelow, useSave } from '@/components/page/form-screen';
import { LinksAbout } from './links';
import { Menu } from '@/components/ui/menu';
import { OnTheMap } from '@/components/maps/maps-box';
import { Panel } from '@/components/page/panel';
import { Slot } from '@/components/touch/arrange';
import { HoldContext } from '@/components/page/box-context';
import { useLines } from '@/components/page/page-scroll';
import { PickField } from '@/components/writing/pick-field';
import { PeopleField } from './people-field';
import { PhotoList } from '@/components/pictures/photo-list';
import { PlaceField } from './place-field';
import { buttonRow } from '@/components/session/session-button';
import { Glyph, WriteChoice } from './write-choice';
import { WritingRow } from '@/components/writing/writing-row';

/** Everything on the page as typed. Numbers become numbers on Save. */
export type EntryDraft = Omit<EntryDetails, 'counter' | 'reminders'> & {
  kind: EntryKind;
  counts: boolean;
  count: string;
  target: string;
  step: string;
  unit: string;
  autoFinish: boolean;
  reminders: TypedReminder[];
  /** Set when a note is really a new place or character. */
  filedAs?: FiledAs;
  /** A to-do counts, has steps, or does neither. */
  hasSteps: boolean;
};

const numberText = (value: number | null) => (value === null ? '' : String(value));

const counterText = ({ count, target, step, unit, autoFinish }: Counter) => ({
  counts: count !== null,
  count: numberText(count),
  target: numberText(target),
  step: numberText(step),
  unit: unit ?? '',
  autoFinish,
});

/** What a note can be saved as instead. */
export type FiledAs = 'place' | 'character';

export function newDraft(kind: EntryKind, start: Partial<EntryDetails> = {}): EntryDraft {
  const { counter, reminders: _, ...details } = { ...blankEntry, ...start };
  return {
    ...details,
    kind,
    reminders: [],
    hasSteps: false,
    ...counterText(counter),
    autoFinish: true,
  };
}

/** Turns a new to-do into a checklist or a counter, and keeps steps already typed. */
export function shapeDraft(draft: EntryDraft, shape: WriteParams['shape']): EntryDraft {
  if (shape === 'counter') return { ...draft, counts: true, hasSteps: false };
  if (shape !== 'checklist') return draft;
  const steps = draft.steps.length > 0 ? draft.steps : [blankStep];
  return { ...draft, counts: false, hasSteps: true, steps };
}

export function toDraft(entry: Entry): EntryDraft {
  const {
    text,
    details,
    place,
    placeId,
    otherPlaceIds,
    discoveryIds,
    personIds,
    discoveryType,
    tabId,
    needsReturn,
    stage,
    needs,
    clues,
    solution,
    pinned,
    kind,
    counter,
  } = entry;
  const parts = {
    text,
    details,
    place,
    placeId,
    otherPlaceIds,
    discoveryIds,
    personIds,
    discoveryType,
    tabId,
    needsReturn,
    stage,
    needs,
    clues,
    solution,
    pinned,
    kind,
  };
  const hasSteps = entry.steps.length > 0;
  return {
    ...parts,
    steps: entry.steps.map(({ id, text: step, optional }) => ({
      id,
      text: step,
      optional,
    })),
    hasSteps,
    reminders: entry.reminders.map(({ id, at, text: then }) => ({
      id,
      at: String(at),
      text: then ?? '',
    })),
    ...counterText(counter),
    autoFinish: (counter.count === null && !hasSteps) || counter.autoFinish,
  };
}

function readCounter(draft: EntryDraft): Counter {
  // Only an item asks how many, and one that is filed somewhere else keeps its number.
  if (draft.kind !== 'todo') {
    return draft.count.trim() ? { ...noCounter, count: parseCount(draft.count) } : noCounter;
  }
  // A checklist has no count, only whether its last step finishes it.
  if (!draft.counts) return { ...noCounter, autoFinish: draft.hasSteps && draft.autoFinish };
  return {
    count: parseCount(draft.count),
    target: parseTarget(draft.target),
    step: parseStep(draft.step),
    unit: draft.unit,
    autoFinish: draft.autoFinish,
  };
}

/** The parts only a to-do has, ready to save. */
export function readGoal(draft: EntryDraft): Pick<EntryDetails, 'counter' | 'reminders' | 'steps'> {
  const isTodo = draft.kind === 'todo';
  return {
    counter: readCounter(draft),
    reminders:
      isTodo && draft.counts
        ? draft.reminders.filter(({ at, text }) => at.trim() || text.trim()).map(parseReminder)
        : [],
    steps: isTodo && draft.hasSteps ? draft.steps : [],
  };
}

/** The same parts as lines of text, for where there is only room for words. Empty when nothing was filled in. */
export function goalWords({ counts, count, target, unit, reminders, hasSteps, steps }: EntryDraft): string {
  if (hasSteps) {
    return steps
      .filter(({ text }) => text.trim())
      .map(({ text, optional }) => `- ${text.trim()}${optional ? ' (optional)' : ''}`)
      .join('\n');
  }
  const [what, soFar, total] = [unit, count, target].map((typed) => typed.trim());
  const then = reminders.filter(({ at, text }) => at.trim() || text.trim());
  if (!counts || !(what || soFar || total || then.length > 0)) return '';
  const numbers = total ? `${soFar || 0} of ${total}` : soFar;
  return [
    `- ${[what, numbers].filter(Boolean).join(': ') || 'Counter'}`,
    ...then.map(({ at, text }) => `- At ${at.trim() || '?'}: ${text.trim() || 'remind me'}`),
  ].join('\n');
}

/** What it is called when the first box is left empty, from whatever else was filled in. Null when nothing was. */
export function nameFor(draft: EntryDraft): string | null {
  const { kind, counts, hasSteps, steps, unit, count, target, needs, clues, details } = draft;
  const words = (list: (string | null | undefined)[]) => list.find((text) => text?.trim())?.trim() ?? null;
  if (kind === 'todo') {
    if (hasSteps) return words([...steps.map(({ text }) => text), details]);
    if (counts) return words([unit, details]) ?? (count.trim() || target.trim() ? 'Counter' : null);
  }
  return words([details, needs, ...clues.map(({ text }) => text)]);
}

type Props = {
  gameId: string;
  gameTitle: string;
  /** Left out when writing a new one. */
  entry?: Entry;
  draft: EntryDraft;
  /** The note a to-do was made from. */
  source?: Entry | null;
  /** What a note is about, when that is another entry. */
  about?: Entry | null;
  onDraft: (draft: EntryDraft) => void;
  onCancel: () => void;
  onSave: (kind: EntryKind, details: EntryDetails, another: boolean, filedAs?: FiledAs) => Promise<void>;
  onDelete?: () => Promise<void>;
  onMakeTodo?: () => void;
};

const prompts: Record<EntryKind, string> = {
  note: 'Anything you want to remember',
  todo: 'What do you want to do next?',
  discovery: 'Anything you want to remember',
};

/** Writing takes the text and Save. Place, people and the rest are optional. */
export function EntryForm(props: Props) {
  const { gameId, gameTitle, entry, source, about, onDraft, onCancel, onSave, onDelete, onMakeTodo } = props;
  const input = useRef<TextInputInstance>(null);
  const [draft, setDraft] = useState(props.draft);
  // Open when something is filled in already, so nothing is linked unseen.
  const [showMore, setShowMore] = useState(
    Boolean(entry || props.draft.place || props.draft.personIds.length > 0),
  );
  const [savedOne, setSavedOne] = useState(false);
  const { saving, problem, run, clearProblem } = useSave();
  const ownTabs = useOwnTabs(gameId) ?? [];
  const people = usePeople(gameId) ?? [];

  function change(part: Partial<EntryDraft>) {
    const next = { ...draft, ...part };
    setDraft(next);
    setSavedOne(false);
    clearProblem();
    onDraft(next);
  }

  const save = (another: boolean) =>
    run(async () => {
      const {
        kind,
        text,
        details,
        place,
        placeId,
        otherPlaceIds,
        discoveryIds,
        personIds,
        discoveryType,
        needsReturn,
        stage,
        needs,
        clues,
        solution,
        pinned,
      } = draft;
      // A draft can remember a tab that was deleted since.
      const tabId = ownTabs.some(({ id }) => id === draft.tabId) ? draft.tabId : null;
      const parts = {
        text: text.trim() ? text : (nameFor(draft) ?? ''),
        details,
        place,
        placeId,
        otherPlaceIds,
        discoveryIds,
        personIds,
        discoveryType,
        tabId,
        needsReturn,
        stage,
        needs,
        clues,
        solution,
        pinned,
      };
      await onSave(
        kind,
        { ...parts, ...readGoal(draft) },
        another,
        kind === 'discovery' ? draft.filedAs : undefined,
      );
      play('file');
      if (!another) return;
      // The next find is usually in the same place.
      setDraft(
        newDraft(kind === 'todo' ? kind : 'note', { place: draft.place, placeId: draft.placeId, tabId }),
      );
      setSavedOne(true);
      input.current?.focus();
    });

  const { kind } = draft;
  const isNew = !entry && !source;
  const filedAs = kind === 'discovery' ? draft.filedAs : undefined;
  const isCode = kind === 'discovery' && draft.discoveryType === 'code';
  // The large box covers the page, so its top says what a new note is about.
  const person = people.find(({ id }) => id === draft.personIds[0]);
  const subject = entry
    ? null
    : about
      ? titleOf(about.text)
      : (person?.name ?? (draft.place ? (draft.place.split('>').at(-1)?.trim() ?? null) : null));
  const name = nameFor(draft);
  // Anything filled in is enough to save.
  const empty = !draft.text.trim() && !name;
  const category =
    filedAs === 'character'
      ? 'person'
      : filedAs || draft.tabId || (kind === 'discovery' && groupOfType(draft.discoveryType)) || 'misc';
  const hasCategory = kind !== 'todo' && !entry?.parentId;
  // Only something new can become a place or a character.
  const canBeNamed = !entry && !about && isPlain(draft);
  function pickCategory(id: string) {
    if (id === category) return;
    const isOwn = ownTabs.some((tab) => tab.id === id);
    const isPlainNote = (isOwn || id === 'misc') && !saysMore(draft) && entry?.kind !== 'discovery';
    change({
      // The rest have more to fill in than a plain note, and what was filled in stays.
      kind: isPlainNote ? 'note' : 'discovery',
      filedAs: id === 'place' ? 'place' : id === 'person' ? 'character' : undefined,
      tabId: isOwn ? id : null,
      discoveryType: isFindGroup(id) ? id : null,
    });
  }
  return (
    <FormScreen
      title={gameTitle}
      onCancel={onCancel}
      save={{ problem, disabled: saving || empty, onPress: () => save(false) }}>
      <Panel main label={entry ? entryKinds[kind] : `New ${entryKinds[kind].toLowerCase()}`}>
        {source && <AppText variant="small">{`From the note “${titleOf(source.text)}”`}</AppText>}
        {about && <AppText variant="small">{`About “${titleOf(about.text)}”`}</AppText>}
        <Field
          ref={input}
          label={`${entryKinds[kind]} text`}
          hideLabel
          // The keys would cover the choices that the other kinds start with.
          autoFocus={!entry && kind === 'note'}
          autoCorrect={!isCode}
          autoCapitalize={isCode ? 'none' : 'sentences'}
          placeholder={name ? `“${name}” if you leave this empty` : prompts[kind]}
          // Short enough on a new one for Save to stay above the keys.
          lines={entry && kind === 'note' ? 6 : 3}
          fills
          value={draft.text}
          onChangeText={(text) => change({ text })}
          writes={isCode ? 'code' : 'page'}
          page={entry && !entry.parentId ? { kind: 'entry', id: entry.id } : undefined}
          row={(shrink) => (
            <WritingRow
              title={subject ? `About “${subject}”` : gameTitle}
              picks={
                hasCategory
                  ? [
                      {
                        label: 'Kind',
                        value: category,
                        options: categoriesFor(ownTabs, canBeNamed),
                        onPick: pickCategory,
                      },
                    ]
                  : []
              }
              save={{
                disabled: saving || empty,
                onPress: () => {
                  // What Save says is on the page.
                  shrink();
                  void save(false);
                },
              }}
            />
          )}
        />
        {hasCategory && (
          <CategoryChips value={category} own={ownTabs} canBeNamed={canBeNamed} onChange={pickCategory} />
        )}
        {filedAs === undefined && category === 'code' && (
          <Field
            label="What it's for"
            placeholder="The safe in the library"
            autoCorrect
            autoCapitalize="sentences"
            value={draft.details ?? ''}
            onChangeText={(details) => change({ details })}
          />
        )}
        {filedAs === undefined && category === 'item' && (
          <Field
            label="How many"
            placeholder="Leave it empty if it doesn't matter"
            keyboardType="number-pad"
            value={draft.count}
            onChangeText={(count) => change({ count })}
          />
        )}
        {kind === 'todo' && <GoalFields draft={draft} change={change} entry={entry} />}
        <Problem text={problem} />
        {savedOne && (
          <AppText variant="small" accessibilityLiveRegion="polite">
            Saved. Write the next one.
          </AppText>
        )}
        <Button label="Save" disabled={saving || empty} onPress={() => save(false)} />
        {isNew && (
          <Button
            label="Save and add another"
            kind="quiet"
            disabled={saving || empty}
            onPress={() => save(true)}
          />
        )}
      </Panel>

      {showMore && !filedAs && kind === 'discovery' && !hasIt.includes(draft.discoveryType) && (
        <WhatYouKnow gameId={gameId} entry={entry} draft={draft} change={change} />
      )}

      {filedAs ? null : showMore ? (
        <Panel label="Details">
          <PlaceField
            gameId={gameId}
            place={draft.place}
            placeId={draft.placeId}
            onChange={(value) => change(value)}
          />
          <OtherPlaces gameId={gameId} draft={draft} change={change} />
          <PeopleField
            gameId={gameId}
            personIds={draft.personIds}
            onChange={(personIds) => change({ personIds })}
          />
          {kind === 'todo' && !entry?.parentId && ownTabs.length > 0 && (
            <View style={{ gap: space.sm }}>
              <AppText variant="small">
                {ownTabs.length === 1
                  ? 'Also show it in your own tab'
                  : 'Also show it in one of your own tabs'}
              </AppText>
              <Chips>
                <OwnTabChips draft={draft} ownTabs={ownTabs} change={change} />
              </Chips>
            </View>
          )}
          {kind === 'todo' && (
            <NotesField
              gameId={gameId}
              sourceId={entry?.sourceId ?? source?.id ?? null}
              draft={draft}
              change={change}
            />
          )}
          {kind !== 'note' && draft.discoveryType !== 'code' && (
            <Field
              label="More about it"
              autoCorrect
              autoCapitalize="sentences"
              lines={3}
              value={draft.details ?? ''}
              onChangeText={(details) => change({ details })}
            />
          )}
          {kind === 'discovery' && category === 'misc' && (
            <Choices
              label="Kind"
              options={otherTypes}
              value={draft.discoveryType}
              onChange={(discoveryType) => change({ discoveryType })}
            />
          )}
          <Chips>
            <Chip
              role="checkbox"
              label="Pin to top"
              selected={draft.pinned}
              onPress={() => change({ pinned: !draft.pinned })}
            />
            {kind === 'discovery' && (
              <Chip
                role="checkbox"
                label="Go back here later"
                selected={draft.needsReturn}
                onPress={() => change({ needsReturn: !draft.needsReturn })}
              />
            )}
          </Chips>
          {entry && entry.originalText !== entry.text && (
            <AppText variant="small">{`First written as “${entry.originalText}”`}</AppText>
          )}
          <SaveBelow problem={problem} disabled={saving || empty} onPress={() => save(false)} />
        </Panel>
      ) : (
        <Button
          label={
            category === 'mystery' || category === 'puzzle'
              ? 'Add clues, place and more'
              : 'Add place, people and more'
          }
          kind="quiet"
          onPress={() => setShowMore(true)}
        />
      )}

      {entry && <OnTheMap gameId={gameId} kind="entry" id={entry.id} />}
      {entry && <PhotoList gameId={gameId} owner={{ personId: null, placeId: null, entryId: entry.id }} />}
      {entry && (
        <LinksAbout
          game={{ id: gameId, title: gameTitle }}
          owner={{ personId: null, placeId: null, entryId: entry.id }}
        />
      )}
      {onMakeTodo && <Button label="Make a to-do from this" kind="quiet" onPress={onMakeTodo} />}
      {entry && <HideButton kind="entry" record={entry} />}
      {onDelete && <Button label="Delete" kind="quiet" disabled={saving} onPress={() => run(onDelete)} />}
    </FormScreen>
  );
}

/** True when nothing is filled in that a place or a character has no room for. */
const isPlain = (draft: EntryDraft) =>
  draft.personIds.length === 0 &&
  draft.discoveryIds.length === 0 &&
  draft.otherPlaceIds.length === 0 &&
  (!draft.place || Boolean(draft.placeId)) &&
  !draft.pinned &&
  !draft.needsReturn &&
  !draft.stage &&
  !draft.needs &&
  !draft.solution &&
  draft.clues.length === 0;

/** Types that have no section of their own. */
const otherTypes = Object.fromEntries(
  Object.entries(discoveryTypes).filter(([type]) => !findGroupIds.some((id) => id === type)),
) as Record<DiscoveryType, string>;

/** The player's own tabs, one of which can hold it. */
function OwnTabChips({
  draft,
  ownTabs,
  change,
}: {
  draft: EntryDraft;
  ownTabs: OwnTab[];
  change: (part: Partial<EntryDraft>) => void;
}) {
  const { discoveryType } = draft;
  return ownTabs.map(({ id, name }) => {
    const selected = !draft.filedAs && draft.tabId === id;
    return (
      <Chip
        key={id}
        role="checkbox"
        label={`${name} tab`}
        selected={selected}
        onPress={() =>
          change({
            tabId: selected ? null : id,
            filedAs: undefined,
            // It is in one tab at a time.
            discoveryType: groupOfType(discoveryType) ? null : discoveryType,
          })
        }
      />
    );
  });
}

type GoalProps = {
  draft: EntryDraft;
  entry?: Entry;
  change: (part: Partial<EntryDraft>) => void;
};

/** What a to-do can have besides its words: steps or a count, and nothing when neither is picked. */
export function GoalFields({ draft, change, entry }: GoalProps) {
  return (
    <>
      <View style={{ flexDirection: 'row', gap: space.md }}>
        {!entry?.parentId && (
          <WriteChoice
            icon="steps"
            label="Add steps"
            about="Do it in parts"
            selected={draft.hasSteps}
            onPress={() =>
              change({
                hasSteps: !draft.hasSteps,
                counts: false,
                steps: draft.steps.length > 0 ? draft.steps : [blankStep],
              })
            }
          />
        )}
        <WriteChoice
          icon="count"
          label="Count"
          about="Like 12 of 50"
          selected={draft.counts}
          onPress={() => change({ counts: !draft.counts, hasSteps: false })}
        />
      </View>
      {draft.counts && <CounterFields draft={draft} change={change} entry={entry} />}
      {draft.hasSteps && <StepFields draft={draft} change={change} />}
    </>
  );
}

type LinkProps = {
  gameId: string;
  draft: EntryDraft;
  change: (part: Partial<EntryDraft>) => void;
};

function OtherPlaces({ gameId, draft, change }: LinkProps) {
  const places = usePlaces(gameId) ?? [];
  if (!draft.place && draft.otherPlaceIds.length === 0) return null;
  return (
    <PickField
      label="Other places"
      add="Add another place"
      options={placeTree(places)
        .filter(({ place }) => place.id !== draft.placeId)
        .map(({ place }) => ({
          id: place.id,
          name: placePath(place.id, places) ?? place.name,
        }))}
      picked={draft.otherPlaceIds}
      onChange={(otherPlaceIds) => change({ otherPlaceIds })}
    />
  );
}

function NotesField({ gameId, sourceId, draft, change }: LinkProps & { sourceId: string | null }) {
  const entries = useEntries(gameId) ?? [];
  return (
    <PickField
      label={sourceId ? 'Other notes it’s about' : 'Notes it’s about'}
      add={sourceId ? 'Link another note' : 'Link a note'}
      options={entries
        .filter(
          ({ id, kind, doneAt }) =>
            kind !== 'todo' && id !== sourceId && (!doneAt || draft.discoveryIds.includes(id)),
        )
        .map(({ id, text }) => ({ id, name: titleOf(text) }))}
      picked={draft.discoveryIds}
      onChange={(discoveryIds) => change({ discoveryIds })}
    />
  );
}

/** The player already has these, so there is nothing to work out. */
const hasIt: (DiscoveryType | null)[] = ['code', 'item', 'power'];

/** What a mystery needs, what is known or guessed about it, and how it turned out. */
function WhatYouKnow({ gameId, entry, draft, change }: LinkProps & { entry?: Entry }) {
  const entries = useEntries(gameId) ?? [];
  const { clues } = draft;
  // Things the player has come first.
  const items = entries
    .filter(({ id, kind }) => kind !== 'todo' && id !== entry?.id)
    .sort((a, b) => Number(hasIt.includes(b.discoveryType)) - Number(hasIt.includes(a.discoveryType)));
  return (
    <Panel label="What you know">
      <Choices
        label="Where it stands"
        options={stages}
        value={draft.stage}
        onChange={(stage) => change({ stage })}
      />
      <Field
        label="What it needs"
        placeholder="A key shaped like the moon"
        autoCorrect
        autoCapitalize="sentences"
        value={draft.needs ?? ''}
        onChangeText={(needs) => change({ needs })}
      />
      <PickField
        label="Things you found that go with it"
        add="Link something you found"
        options={items.map(({ id, text }) => ({ id, name: titleOf(text) }))}
        picked={draft.discoveryIds}
        onChange={(discoveryIds) => change({ discoveryIds })}
      />
      {clues.map((clue, index) => (
        <View key={index} style={styles.line}>
          <View style={styles.number}>
            <Field
              label={clueKinds[clue.kind]}
              placeholder={cluePrompts[clue.kind]}
              autoCorrect
              autoCapitalize="sentences"
              autoFocus={index === clues.length - 1 && !clue.text}
              lines={2}
              value={clue.text}
              onChangeText={(text) => change({ clues: replaceAt(clues, index, { ...clue, text }) })}
            />
          </View>
          <Button
            label="×"
            kind="quiet"
            accessibilityLabel={`Remove ${clueKinds[clue.kind].toLowerCase()} ${index + 1}`}
            onPress={() => change({ clues: replaceAt(clues, index, null) })}
          />
        </View>
      ))}
      <View style={buttonRow}>
        {(Object.keys(clueKinds) as ClueKind[]).map((kind) => (
          <View key={kind} style={styles.add}>
            <Button
              label={`+ ${clueKinds[kind]}`}
              kind="quiet"
              small
              onPress={() => change({ clues: [...clues, { kind, text: '' }] })}
            />
          </View>
        ))}
      </View>
      {(entry?.doneAt || draft.solution) && (
        <Field
          label="How it turned out"
          autoCorrect
          autoCapitalize="sentences"
          lines={2}
          value={draft.solution ?? ''}
          onChangeText={(solution) => change({ solution })}
        />
      )}
    </Panel>
  );
}

const cluePrompts: Record<ClueKind, string> = {
  fact: 'What you know for sure',
  clue: 'What you saw or heard',
  theory: 'What you think is going on',
};

const blankStep = { id: null, text: '', optional: false };

/** The list with one item changed, or taken out. */
const replaceAt = <T,>(list: T[], index: number, item: T | null) =>
  list.flatMap((old, i) => (i !== index ? [old] : item ? [item] : []));

/** The steps of a to-do. Holding one anywhere but in its text lets it be dragged. */
function StepFields({ draft, change }: GoalProps) {
  const { colors } = useTheme();
  const { steps } = draft;
  // A step has no ID until it is saved, and dragging needs to know which is which.
  const [keys, setKeys] = useState(() => steps.map((_, index) => `${index}`));
  const added = useRef(steps.length);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [showMore, setShowMore] = useState(false);
  const stepOf = (key: string) => steps[keys.indexOf(key)];
  const arrange = (next: string[]) => {
    if (next.join() === keys.join()) return false;
    setPasted(null);
    setKeys(next);
    change({ steps: next.map(stepOf) });
    return true;
  };
  /** The last one taken out, until something else happens to it. The messages with Undo are under this page. */
  const [gone, setGone] = useState<{ key: string; index: number; step: (typeof steps)[number] } | null>(null);
  /** What came from the clipboard last, and how it was before, because taking out many by hand is slow. */
  const [pasted, setPasted] = useState<{ count: number; keys: string[]; steps: typeof steps } | null>(null);
  const paste = async () => {
    const found = stepsFrom(await getStringAsync().catch(() => ''));
    setGone(null);
    setPasted({ count: found.length, keys, steps });
    if (found.length === 0) return;
    const written = keys.filter((_, index) => steps[index].text.trim());
    setKeys([...written, ...found.map(() => `${added.current++}`)]);
    change({ steps: [...steps.filter(({ text }) => text.trim()), ...found] });
  };
  const takeOut = (key: string) => {
    const index = keys.indexOf(key);
    setPasted(null);
    // An empty line is nothing to miss.
    setGone(steps[index].text.trim() ? { key, index, step: steps[index] } : null);
    setKeys(keys.filter((other) => other !== key));
    change({ steps: replaceAt(steps, index, null) });
  };
  const bringBack = ({ key, index, step }: NonNullable<typeof gone>) => {
    setGone(null);
    setKeys([...keys.slice(0, index), key, ...keys.slice(index)]);
    change({ steps: [...steps.slice(0, index), step, ...steps.slice(index)] });
  };
  const arranger = useLines(
    keys.join(),
    (key, spot) => arrange(placeLine(keys, key, spot)),
    (key) => ({ label: 'Delete', onDrop: () => takeOut(key) }),
  );
  const add = () => {
    setPasted(null);
    setKeys([...keys, `${added.current++}`]);
    change({ steps: [...steps, blankStep] });
  };
  const edit = (key: string, step: (typeof steps)[number]) => {
    // Undo would take this change back with it.
    setPasted(null);
    change({ steps: replaceAt(steps, keys.indexOf(key), step) });
  };
  const held = menuFor === null ? undefined : stepOf(menuFor);
  return (
    <>
      <View>
        {keys.map((key, index) => {
          const step = steps[index];
          const lift = () => {
            buzz('hold');
            arranger.lift(key, () => setMenuFor(key));
          };
          return (
            <Slot key={key} id={key} arranger={arranger}>
              <HoldContext value={lift}>
                <Pressable
                  accessible={false}
                  onLongPress={lift}
                  style={[styles.step, arranger.heldId === key && { backgroundColor: colors.surface }]}>
                  <Glyph name="grip" color={colors.textMuted} />
                  <View style={styles.number}>
                    <Field
                      label={`Step ${index + 1}`}
                      hideLabel
                      placeholder={`Step ${index + 1}`}
                      autoCorrect
                      autoCapitalize="sentences"
                      autoFocus={index > 0 && index === steps.length - 1 && !step.text}
                      submitBehavior="submit"
                      returnKeyType="next"
                      onSubmitEditing={() => index === steps.length - 1 && step.text.trim() && add()}
                      value={step.text}
                      onChangeText={(text) => edit(key, { ...step, text })}
                    />
                    {step.optional && <AppText variant="small">Optional</AppText>}
                  </View>
                  <Button
                    label="..."
                    kind="quiet"
                    accessibilityLabel={`More for step ${index + 1}`}
                    onPress={() => setMenuFor(key)}
                  />
                </Pressable>
              </HoldContext>
            </Slot>
          );
        })}
      </View>
      {gone && (
        <View style={styles.gone}>
          <AppText variant="small" numberOfLines={2} style={styles.number}>
            {`Deleted “${titleOf(gone.step.text)}”`}
          </AppText>
          <Button
            label="Undo"
            kind="quiet"
            small
            accessibilityLabel="Undo deleting the step"
            onPress={() => bringBack(gone)}
          />
        </View>
      )}
      {pasted && (
        <View style={styles.gone}>
          <AppText variant="small" accessibilityLiveRegion="polite" style={styles.number}>
            {pasted.count === 0
              ? 'Nothing to paste. Copy a list first, with each step on a line of its own.'
              : `Added ${pasted.count} ${pasted.count === 1 ? 'step' : 'steps'}`}
          </AppText>
          {pasted.count > 0 && (
            <Button
              label="Undo"
              kind="quiet"
              small
              accessibilityLabel="Undo pasting the list"
              onPress={() => {
                setKeys(pasted.keys);
                change({ steps: pasted.steps });
                setPasted(null);
              }}
            />
          )}
        </View>
      )}
      <View style={buttonRow}>
        <View style={styles.number}>
          <Button label="+ Step" kind="quiet" small onPress={add} />
        </View>
        <View style={styles.number}>
          <Button
            label="Paste a list"
            accessibilityHint="Makes a step of each line you copied"
            kind="quiet"
            small
            onPress={() => void paste()}
          />
        </View>
      </View>
      {steps.length > 1 && <AppText variant="small">Hold a step and drag it to move it.</AppText>}
      {showMore ? (
        <Chips>
          <Chip
            role="checkbox"
            label="Tick it off after the last step"
            selected={draft.autoFinish}
            onPress={() => change({ autoFinish: !draft.autoFinish })}
          />
        </Chips>
      ) : (
        <MoreLink label="More for steps" onPress={() => setShowMore(true)} />
      )}
      {held && menuFor !== null && (
        <Menu
          title={`Step ${keys.indexOf(menuFor) + 1}`}
          onClose={() => setMenuFor(null)}
          items={[
            {
              label: held.optional ? 'Not optional' : 'Optional',
              onPress: () => edit(menuFor, { ...held, optional: !held.optional }),
            },
            ...(keys.indexOf(menuFor) > 0
              ? [{ label: 'Move up', onPress: () => arrange(moveBy(keys, menuFor, -1)) }]
              : []),
            ...(keys.indexOf(menuFor) < keys.length - 1
              ? [{ label: 'Move down', onPress: () => arrange(moveBy(keys, menuFor, 1)) }]
              : []),
            {
              label: 'Delete step',
              onPress: () => takeOut(menuFor),
            },
          ]}
        />
      )}
    </>
  );
}

/** What most to-dos never need waits behind one line. */
function MoreLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ paddingVertical: space.xs }}>
      <AppText tone="link">{label}</AppText>
    </Pressable>
  );
}

/** A to-do that comes by itself at a number. One empty line is there from the start. */
function AtNumberFields({ draft, change, entry }: GoalProps) {
  const reminders = draft.reminders.length > 0 ? draft.reminders : [{ id: null, at: '', text: '' }];
  const wasReached = (id: string | null) => entry?.reminders.find((old) => old.id === id)?.reachedAt;
  return (
    <>
      {reminders.map((reminder, index) => (
        <View key={index} style={{ gap: space.sm }}>
          <View style={[styles.line, { alignItems: 'center' }]}>
            <AppText>When I reach</AppText>
            <View style={styles.at}>
              <Field
                label="When I reach"
                hideLabel
                placeholder="20"
                keyboardType="number-pad"
                value={reminder.at}
                onChangeText={(at) => change({ reminders: replaceAt(reminders, index, { ...reminder, at }) })}
              />
            </View>
          </View>
          <Field
            label="add this to-do"
            placeholder="Return to Spider Faces"
            autoCorrect
            autoCapitalize="sentences"
            value={reminder.text}
            onChangeText={(text) => change({ reminders: replaceAt(reminders, index, { ...reminder, text }) })}
          />
          {wasReached(reminder.id) && (
            <Chips>
              <Chip
                role="checkbox"
                label="Already added. Add it again next time"
                selected={Boolean(reminder.again)}
                onPress={() =>
                  change({ reminders: replaceAt(reminders, index, { ...reminder, again: !reminder.again }) })
                }
              />
            </Chips>
          )}
        </View>
      ))}
      {reminders.some(({ at }) => at.trim()) && (
        <Button
          label="+ Another number"
          kind="quiet"
          small
          onPress={() => change({ reminders: [...reminders, { id: null, at: '', text: '' }] })}
        />
      )}
    </>
  );
}

function CounterFields({ draft, change, entry }: GoalProps) {
  const [count, target] = [draft.count, draft.target].map((text) => Number(text.trim() || 0));
  const isPast = target > 0 && count > target;
  const [showMore, setShowMore] = useState(
    draft.reminders.length > 0 || (draft.step !== '' && draft.step !== '1'),
  );
  return (
    <>
      <Field
        label="Count what?"
        placeholder="Gold spiders"
        value={draft.unit}
        onChangeText={(unit) => change({ unit })}
      />
      <View style={styles.numbers}>
        <View style={styles.number}>
          <Field
            label="So far"
            placeholder="0"
            keyboardType="number-pad"
            value={draft.count}
            onChangeText={(text) => change({ count: text })}
          />
        </View>
        <View style={styles.number}>
          <Field
            label="Out of"
            placeholder="Not sure"
            keyboardType="number-pad"
            value={draft.target}
            onChangeText={(text) => change({ target: text })}
          />
        </View>
      </View>
      {isPast && (
        <AppText variant="small">You have more than the total. Both numbers are kept as they are.</AppText>
      )}
      {showMore ? (
        <>
          <AtNumberFields draft={draft} change={change} entry={entry} />
          <Field
            label="Each tap on + adds"
            placeholder="1"
            keyboardType="number-pad"
            value={draft.step}
            onChangeText={(text) => change({ step: text })}
          />
          <Chips>
            <Chip
              role="checkbox"
              label="Tick it off at the total"
              selected={draft.autoFinish}
              onPress={() => change({ autoFinish: !draft.autoFinish })}
            />
          </Chips>
        </>
      ) : (
        <MoreLink label="More for counting" onPress={() => setShowMore(true)} />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  numbers: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-end' },
  number: { flex: 1 },
  line: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-end' },
  at: { width: 104 },
  step: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.xs },
  gone: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  add: { flexGrow: 1 },
});
