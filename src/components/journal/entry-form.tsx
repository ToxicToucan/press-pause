/**
 * The form for a note or a to-do. The Save button at the top of it is where a note starts its way
 * into the database.
 */

import { useRef, useState } from 'react';
import { View, type TextInputInstance } from 'react-native';

import { discoveryTypes, type DiscoveryType, entryKinds, type EntryKind } from '@/domain/journal/entry-kinds';
import type { Entry, EntryDetails } from '@/domain/journal/entry';
import { findGroupIds, groupOfType, isFindGroup, saysMore } from '@/domain/journal/note-categories';
import { titleOf } from '@/domain/writing/markdown';
import { placePath, placeTree } from '@/domain/world/place';
import type { OwnTab } from '@/domain/games/own-tab';
import { useEntries, useOwnTabs, usePeople, usePlaces } from '@/state/records';
import { play } from '@/state/sounds';
import { space } from '@/theme';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Chip, Chips } from '@/components/ui/chip';
import { Choices } from '@/components/ui/choices';
import { Field } from '@/components/writing/field';
import { FormScreen, Problem, SaveBelow, useSave } from '@/components/page/form-screen';
import { OnTheMap } from '@/components/maps/maps-box';
import { Panel } from '@/components/page/panel';
import { PickField } from '@/components/writing/pick-field';
import { NewPhotos, type PhotosToAdd } from '@/components/pictures/new-photos';
import { PhotoList } from '@/components/pictures/photo-list';
import { SketchList } from '@/components/sketch/sketch-list';
import { WritingRow } from '@/components/writing/writing-row';

import { categoriesFor, CategoryChips } from './category-chips';
import { HideButton } from './spoilers';
import { LinksAbout } from './links';
import { PeopleField } from './people-field';
import { PlaceField } from './place-field';
import { type EntryDraft, type FiledAs, newDraft, readGoal, nameFor } from './entry-draft';
import { GoalFields } from './goal-fields';
import { type LinkProps, typesInHand, WhatYouKnow } from './what-you-know';

/** Where Save goes: back, on to one more, or to a sheet to draw on for this one. */
export type AfterSave = 'close' | 'another' | 'draw';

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
  onSave: (kind: EntryKind, details: EntryDetails, next: AfterSave, filedAs?: FiledAs) => Promise<void>;
  /** A sheet in place of the form, while nothing is written yet. */
  onDraw?: () => void;
  onDelete?: () => Promise<void>;
  onMakeTodo?: () => void;
  /** For something new, which has no page of its own for its photos yet. */
  newPhotos?: Pick<PhotosToAdd, 'photos' | 'change'>;
};

const prompts: Record<EntryKind, string> = {
  note: 'Anything you want to remember',
  todo: 'What do you want to do next?',
  discovery: 'Anything you want to remember',
};

/** Writing takes the text and Save. Place, people and the rest are optional. */
export function EntryForm(props: Props) {
  const { gameId, gameTitle, entry, source, about, onDraft, onCancel, onSave, onDraw, onDelete, onMakeTodo } =
    props;
  const { newPhotos } = props;
  const toAdd = newPhotos?.photos ?? [];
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

  /**
   * Trip of a note, stop 1 of 7 (docs/CODE.md follows all of it): Save was tapped.
   *
   * Turns what is on the form into an entry and hands it to the page. `another` keeps the form open
   * for one more.
   */
  const save = (next: AfterSave) =>
    run(async () => {
      const {
        kind,
        text,
        aliases,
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
        text: text.trim() ? text : (nameFor(draft) ?? (toAdd.length > 0 ? 'Photo' : '')),
        aliases,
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
        next,
        kind === 'discovery' ? draft.filedAs : undefined,
      );
      play('file');
      if (next !== 'another') return;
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
  const empty = !draft.text.trim() && !name && toAdd.length === 0;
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
      save={{
        problem,
        disabled: saving,
        why: empty && 'Write something first.',
        onPress: () => save('close'),
      }}>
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
                disabled: saving,
                why: empty && 'Write something first.',
                onPress: () => {
                  // What Save says is on the page.
                  shrink();
                  void save('close');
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
        <Button
          label="Save"
          disabled={saving}
          why={empty && 'Write something first.'}
          onPress={() => save('close')}
        />
        {isNew && (
          <Button
            label="Save and add another"
            kind="quiet"
            disabled={saving || empty}
            onPress={() => save('another')}
          />
        )}
      </Panel>

      {showMore && !filedAs && kind === 'discovery' && !typesInHand.includes(draft.discoveryType) && (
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
          {category === 'item' && (
            <Field
              label="Other names, one per line"
              placeholder="What a guide or another language calls it"
              autoCapitalize="words"
              lines={2}
              value={draft.aliases.join('\n')}
              onChangeText={(aliases) => change({ aliases: aliases.split('\n') })}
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
          <SaveBelow
            problem={problem}
            disabled={saving}
            why={empty && 'Write something first.'}
            onPress={() => save('close')}
          />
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

      {newPhotos && (
        <Panel label="Photos" note={toAdd.length > 0 ? String(toAdd.length) : undefined}>
          <NewPhotos {...newPhotos} />
        </Panel>
      )}
      {entry && <SketchList gameId={gameId} entryId={entry.id} />}
      {isNew && !filedAs && (
        <Button
          label="Add a drawing"
          kind="quiet"
          disabled={saving}
          why={empty && kind === 'todo' && 'Write the to-do first.'}
          accessibilityHint={empty ? undefined : 'Saves this first'}
          onPress={() => (empty ? onDraw?.() : save('draw'))}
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

/** More places than one, once the first is set. */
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

/** Links to other notes. */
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
