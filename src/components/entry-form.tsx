import { useRef, useState } from 'react';
import { StyleSheet, View, type TextInputInstance } from 'react-native';

import {
  noCounter,
  parseCount,
  parseReminder,
  parseStep,
  parseTarget,
  type Counter,
  type TypedReminder,
} from '@/domain/counter';
import { clueKinds, stages, type ClueKind } from '@/domain/clues';
import {
  blankEntry,
  discoveryTypes,
  type DiscoveryType,
  entryKinds,
  type Entry,
  type EntryDetails,
  type EntryKind,
} from '@/domain/entry';
import { findGroupIds, findGroups, groupOfType } from '@/domain/finds';
import { placePath, placeTree } from '@/domain/place';
import type { OwnTab } from '@/domain/own-tab';
import { useEntries, useOwnTabs, usePlaces } from '@/state/journal-provider';
import { space } from '@/theme';

import { AppText } from './app-text';
import { Button } from './button';
import { Chip, Chips, SideChips } from './chip';
import { Choices } from './choices';
import type { WriteParams } from './entries';
import { Field } from './field';
import { HideButton } from './hidden';
import { FormScreen, Problem, SaveBelow, useSave } from './form-screen';
import { LinksAbout } from './links';
import { OnTheMap } from './maps-box';
import { Panel } from './panel';
import { PickField } from './pick-field';
import { PeopleField } from './people-field';
import { PhotoList } from './photo-list';
import { PlaceField } from './place-field';
import { buttonRow } from './session-button';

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
  /** Set when a discovery is really a new place or character. */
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

/** The other lists a discovery can go to instead. */
export type FiledAs = 'place' | 'character';

export function newDraft(kind: EntryKind, start: Partial<EntryDetails> = {}): EntryDraft {
  const { counter, reminders: _, ...details } = { ...blankEntry, ...start };
  return { ...details, kind, reminders: [], hasSteps: false, ...counterText(counter), autoFinish: true };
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
    steps: entry.steps.map(({ id, text: step, optional }) => ({ id, text: step, optional })),
    hasSteps,
    reminders: entry.reminders.map(({ id, at, text: then }) => ({ id, at: String(at), text: then ?? '' })),
    ...counterText(counter),
    autoFinish: (counter.count === null && !hasSteps) || counter.autoFinish,
  };
}

function readCounter(draft: EntryDraft): Counter {
  if (draft.kind !== 'todo') return noCounter;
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
function readGoal(draft: EntryDraft): Pick<EntryDetails, 'counter' | 'reminders' | 'steps'> {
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

type Props = {
  gameId: string;
  gameTitle: string;
  /** Left out when writing a new one. */
  entry?: Entry;
  draft: EntryDraft;
  /** The discovery this belongs with. */
  source?: Entry | null;
  onDraft: (draft: EntryDraft) => void;
  onCancel: () => void;
  onSave: (kind: EntryKind, details: EntryDetails, another: boolean, filedAs?: FiledAs) => Promise<void>;
  onDelete?: () => Promise<void>;
  onMakeTodo?: () => void;
};

const prompts: Record<EntryKind, string> = {
  note: 'Anything you want to remember',
  todo: 'What do you want to do next?',
  discovery: 'What did you find?',
};

/** Writing takes the text and Save. Place, people and the rest are optional. */
export function EntryForm(props: Props) {
  const { gameId, gameTitle, entry, source, onDraft, onCancel, onSave, onDelete, onMakeTodo } = props;
  const input = useRef<TextInputInstance>(null);
  const [draft, setDraft] = useState(props.draft);
  // Open when something is filled in already, so nothing is linked unseen.
  const [showMore, setShowMore] = useState(
    Boolean(entry || props.draft.place || props.draft.personIds.length > 0),
  );
  const [savedOne, setSavedOne] = useState(false);
  const { saving, problem, run, clearProblem } = useSave();
  const ownTabs = useOwnTabs(gameId) ?? [];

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
      };
      await onSave(
        kind,
        { ...parts, ...readGoal(draft) },
        another,
        kind === 'discovery' ? draft.filedAs : undefined,
      );
      if (!another) return;
      // The next find is usually in the same place.
      setDraft(newDraft(kind, { place: draft.place, placeId: draft.placeId, tabId }));
      setSavedOne(true);
      input.current?.focus();
    });

  const { kind } = draft;
  // What kind it is can still be anything.
  const isNew = !entry && !source;
  const filedAs = kind === 'discovery' ? draft.filedAs : undefined;
  const isCode = kind === 'discovery' && draft.discoveryType === 'code';
  const empty = !draft.text.trim();
  return (
    <FormScreen title={gameTitle} onCancel={onCancel}>
      <Panel main label={entry ? entryKinds[kind] : `New ${entryKinds[kind].toLowerCase()}`}>
        {source && <AppText variant="small">{`From the discovery “${source.text}”`}</AppText>}
        <Field
          ref={input}
          label={`${entryKinds[kind]} text`}
          hideLabel
          // The keys would cover the choices that the other kinds start with.
          autoFocus={!entry && kind === 'note'}
          autoCorrect={!isCode}
          autoCapitalize={isCode ? 'none' : 'sentences'}
          placeholder={prompts[kind]}
          // Short enough on a new one for Save to stay above the keys.
          lines={entry && kind === 'note' ? 6 : 3}
          value={draft.text}
          onChangeText={(text) => change({ text })}
        />
        {isNew && (
          <SideChips accessibilityRole="radiogroup">
            {(Object.keys(entryKinds) as EntryKind[]).map((id) => (
              <Chip
                key={id}
                role="radio"
                label={entryKinds[id]}
                selected={kind === id}
                onPress={() => change({ kind: id })}
              />
            ))}
            <OwnTabChips draft={draft} ownTabs={ownTabs} change={change} />
          </SideChips>
        )}
        {kind === 'discovery' && (
          <FindPicker
            draft={draft}
            // Only something new can become a place or a character.
            canLeave={!entry && isPlain(draft)}
            // On a new one they are in the row above.
            ownTabs={isNew ? [] : ownTabs}
            inOneRow={isNew}
            change={change}
          />
        )}
        {kind !== 'discovery' && !isNew && !entry?.parentId && ownTabs.length > 0 && (
          <>
            <AppText variant="small">
              {ownTabs.length === 1 ? 'Also show it in your own tab' : 'Also show it in one of your own tabs'}
            </AppText>
            <Chips>
              <OwnTabChips draft={draft} ownTabs={ownTabs} change={change} />
            </Chips>
          </>
        )}
        {kind === 'todo' && (
          <Chips>
            <Chip
              role="checkbox"
              label="Add a counter"
              selected={draft.counts}
              onPress={() => change({ counts: !draft.counts, hasSteps: false })}
            />
            {!entry?.parentId && (
              <Chip
                role="checkbox"
                label="Make it a checklist"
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
          </Chips>
        )}
        {kind === 'todo' && draft.counts && <CounterFields draft={draft} change={change} entry={entry} />}
        {kind === 'todo' && draft.hasSteps && <StepFields draft={draft} change={change} />}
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
          {kind === 'todo' && (
            <DiscoveriesField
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
          {kind === 'discovery' && (
            <Choices
              label="Or something else"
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
        <Button label="Add place, people and more" kind="quiet" onPress={() => setShowMore(true)} />
      )}

      {showMore && !filedAs && kind === 'discovery' && !hasIt.includes(draft.discoveryType) && (
        <WhatYouKnow gameId={gameId} entry={entry} draft={draft} change={change} />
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

type FindProps = {
  draft: EntryDraft;
  canLeave: boolean;
  ownTabs: OwnTab[];
  /** Scrolls sideways, so what is below stays in reach. */
  inOneRow: boolean;
  change: (part: Partial<EntryDraft>) => void;
};

/** The player's own tabs, one of which can hold it. */
function OwnTabChips({ draft, ownTabs, change }: Omit<FindProps, 'canLeave' | 'inOneRow'>) {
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

/** Where to file a discovery. Tapping nothing leaves it unsorted. */
function FindPicker({ draft, canLeave, ownTabs, inOneRow, change }: FindProps) {
  const Row = inOneRow ? SideChips : Chips;
  const { filedAs, discoveryType } = draft;
  const group = filedAs || draft.tabId ? null : groupOfType(discoveryType);
  return (
    <>
      {!inOneRow && <AppText variant="small">File it under, if you like</AppText>}
      <Row>
        {(canLeave || filedAs) &&
          (['place', 'character'] as const).map((id) => (
            <Chip
              key={id}
              role="checkbox"
              label={id === 'place' ? 'Place' : 'Character'}
              selected={filedAs === id}
              onPress={() =>
                change({ filedAs: filedAs === id ? undefined : id, discoveryType: null, tabId: null })
              }
            />
          ))}
        {findGroupIds.map((id) => (
          <Chip
            key={id}
            role="checkbox"
            label={findGroups[id].label}
            selected={group === id}
            onPress={() =>
              change({ filedAs: undefined, discoveryType: group === id ? null : id, tabId: null })
            }
          />
        ))}
        <OwnTabChips draft={draft} ownTabs={ownTabs} change={change} />
      </Row>
      {group === 'code' && (
        <Field
          label="What it's for"
          placeholder="The safe in the library"
          autoCorrect
          autoCapitalize="sentences"
          value={draft.details ?? ''}
          onChangeText={(details) => change({ details })}
        />
      )}
      {filedAs && (
        <AppText variant="small">
          {filedAs === 'place' ? 'It goes to Places by this name.' : 'They go to Characters by this name.'}
        </AppText>
      )}
    </>
  );
}

type GoalProps = { draft: EntryDraft; entry?: Entry; change: (part: Partial<EntryDraft>) => void };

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
        .map(({ place }) => ({ id: place.id, name: placePath(place.id, places) ?? place.name }))}
      picked={draft.otherPlaceIds}
      onChange={(otherPlaceIds) => change({ otherPlaceIds })}
    />
  );
}

function DiscoveriesField({ gameId, sourceId, draft, change }: LinkProps & { sourceId: string | null }) {
  const entries = useEntries(gameId) ?? [];
  return (
    <PickField
      label={sourceId ? 'Other discoveries' : 'Discoveries'}
      add={sourceId ? 'Link another discovery' : 'Link a discovery'}
      options={entries
        .filter(
          ({ id, kind, doneAt }) =>
            kind === 'discovery' && id !== sourceId && (!doneAt || draft.discoveryIds.includes(id)),
        )
        .map(({ id, text }) => ({ id, name: text }))}
      picked={draft.discoveryIds}
      onChange={(discoveryIds) => change({ discoveryIds })}
    />
  );
}

/** The player already has these, so there is nothing to work out. */
const hasIt: (DiscoveryType | null)[] = ['code', 'item', 'power'];

/** What a discovery needs, what is known or guessed about it, and how it turned out. */
function WhatYouKnow({ gameId, entry, draft, change }: LinkProps & { entry?: Entry }) {
  const entries = useEntries(gameId) ?? [];
  const { clues } = draft;
  // Things the player has come first.
  const items = entries
    .filter(({ id, kind }) => kind === 'discovery' && id !== entry?.id)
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
        options={items.map(({ id, text }) => ({ id, name: text }))}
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

function StepFields({ draft, change }: GoalProps) {
  const { steps } = draft;
  const add = () => change({ steps: [...steps, blankStep] });
  return (
    <>
      {steps.map((step, index) => (
        // Rows keep their place while typing, so their number is their key.
        <View key={index} style={styles.line}>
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
              onChangeText={(text) => change({ steps: replaceAt(steps, index, { ...step, text }) })}
            />
          </View>
          <Chip
            role="checkbox"
            label="Optional"
            selected={step.optional}
            onPress={() => change({ steps: replaceAt(steps, index, { ...step, optional: !step.optional }) })}
          />
          <Button
            label="×"
            kind="quiet"
            accessibilityLabel={`Remove step ${index + 1}`}
            onPress={() => change({ steps: replaceAt(steps, index, null) })}
          />
        </View>
      ))}
      <Button label="Add a step" kind="quiet" onPress={add} />
      <Chips>
        <Chip
          role="checkbox"
          label="Finish it with the last step"
          selected={draft.autoFinish}
          onPress={() => change({ autoFinish: !draft.autoFinish })}
        />
      </Chips>
    </>
  );
}

function ReminderFields({ draft, change, entry }: GoalProps) {
  const { reminders } = draft;
  const wasReached = (id: string | null) => entry?.reminders.find((old) => old.id === id)?.reachedAt;
  return (
    <>
      {reminders.map((reminder, index) => (
        <View key={index}>
          <View style={styles.line}>
            <View style={styles.at}>
              <Field
                label="Remind me at"
                placeholder="20"
                keyboardType="number-pad"
                value={reminder.at}
                onChangeText={(at) => change({ reminders: replaceAt(reminders, index, { ...reminder, at }) })}
              />
            </View>
            <View style={styles.number}>
              <Field
                label="Then add this to-do"
                placeholder="Optional"
                autoCorrect
                autoCapitalize="sentences"
                value={reminder.text}
                onChangeText={(text) =>
                  change({ reminders: replaceAt(reminders, index, { ...reminder, text }) })
                }
              />
            </View>
            <Button
              label="×"
              kind="quiet"
              accessibilityLabel={`Remove reminder ${index + 1}`}
              onPress={() => change({ reminders: replaceAt(reminders, index, null) })}
            />
          </View>
          {wasReached(reminder.id) && (
            <Chips>
              <Chip
                role="checkbox"
                label="Reached. Remind me again"
                selected={Boolean(reminder.again)}
                onPress={() =>
                  change({ reminders: replaceAt(reminders, index, { ...reminder, again: !reminder.again }) })
                }
              />
            </Chips>
          )}
        </View>
      ))}
      <Button
        label={reminders.length > 0 ? 'Add another reminder' : 'Add a reminder'}
        kind="quiet"
        onPress={() => change({ reminders: [...reminders, { id: null, at: '', text: '' }] })}
      />
    </>
  );
}

function CounterFields({ draft, change, entry }: GoalProps) {
  const [count, target] = [draft.count, draft.target].map((text) => Number(text.trim() || 0));
  const isPast = target > 0 && count > target;
  return (
    <>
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
            placeholder="?"
            keyboardType="number-pad"
            value={draft.target}
            onChangeText={(text) => change({ target: text })}
          />
        </View>
        <View style={styles.number}>
          <Field
            label="Each tap adds"
            placeholder="1"
            keyboardType="number-pad"
            value={draft.step}
            onChangeText={(text) => change({ step: text })}
          />
        </View>
      </View>
      <Field
        label="Of what"
        placeholder="gold spiders"
        value={draft.unit}
        onChangeText={(unit) => change({ unit })}
      />
      <AppText variant="small">
        {isPast
          ? 'You have more than the total. Both numbers are kept as they are.'
          : 'Leave the total empty if you don’t know it.'}
      </AppText>
      <Chips>
        <Chip
          role="checkbox"
          label="Finish it at the total"
          selected={draft.autoFinish}
          onPress={() => change({ autoFinish: !draft.autoFinish })}
        />
      </Chips>
      <ReminderFields draft={draft} change={change} entry={entry} />
    </>
  );
}

const styles = StyleSheet.create({
  numbers: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-end' },
  number: { flex: 1 },
  line: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-end' },
  at: { width: 104 },
  add: { flexGrow: 1 },
});
