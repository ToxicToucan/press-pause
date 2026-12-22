import { useRef, useState } from 'react';
import { StyleSheet, View, type TextInputInstance } from 'react-native';

import { noCounter, parseCount, parseStep, parseTarget, type Counter } from '@/domain/counter';
import {
  blankEntry,
  discoveryTypes,
  entryKinds,
  type Entry,
  type EntryDetails,
  type EntryKind,
} from '@/domain/entry';
import { space } from '@/theme';

import { AppText } from './app-text';
import { Button } from './button';
import { Chip, Chips } from './chip';
import { Choices } from './choices';
import { Field } from './field';
import { FormScreen, Problem, useSave } from './form-screen';
import { LinksAbout } from './links';
import { Panel } from './panel';
import { PeopleField } from './people-field';
import { PlaceField } from './place-field';

/** Everything on the page as typed. Numbers become numbers on Save. */
export type EntryDraft = Omit<EntryDetails, 'counter'> & {
  kind: EntryKind;
  counts: boolean;
  count: string;
  target: string;
  step: string;
  unit: string;
  autoFinish: boolean;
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

export function newDraft(kind: EntryKind, start: Partial<EntryDetails> = {}): EntryDraft {
  const { counter, ...details } = { ...blankEntry, ...start };
  return { ...details, kind, ...counterText(counter), autoFinish: true };
}

export function toDraft(entry: Entry): EntryDraft {
  const { text, details, place, placeId, personIds, discoveryType, needsReturn, pinned, kind, counter } =
    entry;
  const parts = { text, details, place, placeId, personIds, discoveryType, needsReturn, pinned, kind };
  return { ...parts, ...counterText(counter), autoFinish: counter.count === null || counter.autoFinish };
}

function readCounter(draft: EntryDraft): Counter {
  if (draft.kind !== 'todo' || !draft.counts) return noCounter;
  return {
    count: parseCount(draft.count),
    target: parseTarget(draft.target),
    step: parseStep(draft.step),
    unit: draft.unit,
    autoFinish: draft.autoFinish,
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
  onSave: (kind: EntryKind, details: EntryDetails, another: boolean) => Promise<void>;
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

  function change(part: Partial<EntryDraft>) {
    const next = { ...draft, ...part };
    setDraft(next);
    setSavedOne(false);
    clearProblem();
    onDraft(next);
  }

  const save = (another: boolean) =>
    run(async () => {
      const { kind, counts, count, target, step, unit, autoFinish, ...details } = draft;
      const counter = readCounter({ ...details, kind, counts, count, target, step, unit, autoFinish });
      await onSave(kind, { ...details, counter }, another);
      if (!another) return;
      // The next find is usually in the same place.
      setDraft(newDraft(kind, { place: draft.place, placeId: draft.placeId }));
      setSavedOne(true);
      input.current?.focus();
    });

  const { kind } = draft;
  const empty = !draft.text.trim();
  return (
    <FormScreen title={gameTitle} onCancel={onCancel}>
      <Panel main label={entry ? entryKinds[kind] : `New ${entryKinds[kind].toLowerCase()}`}>
        {!entry && !source && (
          <Chips accessibilityRole="radiogroup">
            {(Object.keys(entryKinds) as EntryKind[]).map((id) => (
              <Chip
                key={id}
                role="radio"
                label={entryKinds[id]}
                selected={kind === id}
                onPress={() => change({ kind: id })}
              />
            ))}
          </Chips>
        )}
        {source && <AppText variant="small">{`From the discovery “${source.text}”`}</AppText>}
        <Field
          ref={input}
          label={`${entryKinds[kind]} text`}
          hideLabel
          autoFocus={!entry}
          autoCorrect
          autoCapitalize="sentences"
          placeholder={prompts[kind]}
          lines={kind === 'note' ? 6 : 3}
          value={draft.text}
          onChangeText={(text) => change({ text })}
        />
        {kind === 'todo' && (
          <Chips>
            <Chip
              role="checkbox"
              label="Count it"
              selected={draft.counts}
              onPress={() => change({ counts: !draft.counts })}
            />
          </Chips>
        )}
        {kind === 'todo' && draft.counts && <CounterFields draft={draft} change={change} />}
        <Problem text={problem} />
        {savedOne && (
          <AppText variant="small" accessibilityLiveRegion="polite">
            Saved. Write the next one.
          </AppText>
        )}
        <Button label="Save" disabled={saving || empty} onPress={() => save(false)} />
        {!entry && !source && (
          <Button
            label="Save and add another"
            kind="quiet"
            disabled={saving || empty}
            onPress={() => save(true)}
          />
        )}
      </Panel>

      {showMore ? (
        <Panel label="Details">
          <PlaceField
            gameId={gameId}
            place={draft.place}
            placeId={draft.placeId}
            onChange={(value) => change(value)}
          />
          <PeopleField
            gameId={gameId}
            personIds={draft.personIds}
            onChange={(personIds) => change({ personIds })}
          />
          {kind !== 'note' && (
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
              label="Type"
              options={discoveryTypes}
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
                label="Go back here"
                selected={draft.needsReturn}
                onPress={() => change({ needsReturn: !draft.needsReturn })}
              />
            )}
          </Chips>
          {entry && entry.originalText !== entry.text && (
            <AppText variant="small">{`First written as “${entry.originalText}”`}</AppText>
          )}
        </Panel>
      ) : (
        <Button label="Add place, people and more" kind="quiet" onPress={() => setShowMore(true)} />
      )}

      {entry && (
        <LinksAbout
          game={{ id: gameId, title: gameTitle }}
          owner={{ personId: null, placeId: null, entryId: entry.id }}
        />
      )}
      {onMakeTodo && <Button label="Make a to-do from this" kind="quiet" onPress={onMakeTodo} />}
      {onDelete && <Button label="Delete" kind="quiet" disabled={saving} onPress={() => run(onDelete)} />}
    </FormScreen>
  );
}

type CounterProps = { draft: EntryDraft; change: (part: Partial<EntryDraft>) => void };

function CounterFields({ draft, change }: CounterProps) {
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
    </>
  );
}

const styles = StyleSheet.create({
  numbers: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-end' },
  number: { flex: 1 },
});
