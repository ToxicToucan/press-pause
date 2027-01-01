/** A note or a to-do, open to read. */

import { router } from 'expo-router';
import { View } from 'react-native';

import { stages } from '@/domain/journal/clues';
import { linkedElsewhere } from '@/domain/journal/try-here';
import { describeDay } from '@/domain/basics/dates';
import { isAbout, isFrom, type Entry, type Step } from '@/domain/journal/entry';
import { entryDocument } from '@/domain/writing/document';
import { nameOfKind } from '@/domain/journal/note-categories';
import { titleOf, toWords } from '@/domain/writing/markdown';
import { wordsToSearch } from '@/domain/writing/note-search';
import { toSvg } from '@/domain/sketch/svg';
import type { Person } from '@/domain/world/person';
import { placePath, type Place } from '@/domain/world/place';
import { readEntry } from '@/domain/writing/reading';
import { useEntries, useNoteSketches, useOwnTabs, usePeople, usePlaces } from '@/state/records';
import { useToday } from '@/state/today';
import { printColors } from '@/theme/sketch-ink';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Check } from '@/components/ui/check-row';
import { doneWord, useEntryActions, writeEntry } from '@/components/journal/entry-actions';
import { EntryTools } from '@/components/journal/entries';
import { Fact } from '@/components/ui/fact';
import { HideButton } from '@/components/journal/spoilers';
import { LinkRow } from '@/components/ui/link-row';
import { LinksAbout } from '@/components/journal/links';
import { OnTheMap } from '@/components/maps/maps-box';
import { Panel } from '@/components/page/panel';
import { TryHere, useTrySuggestions } from '@/components/journal/try-here';
import { PhotoList } from '@/components/pictures/photo-list';
import { SketchList } from '@/components/sketch/sketch-list';
import { openPerson, openPlace, openRead } from '@/components/journal/game-routes';

import { Passages } from './reading';
import { ReadRecord, type ReadProps } from './read-record';

/** A note or a to-do, with everything it is linked to. */
export function ReadEntry({ game, record: id, ...props }: ReadProps) {
  const all = useEntries(game.id);
  const now = useToday();
  const people = usePeople(game.id);
  const places = usePlaces(game.id);
  const tabs = useOwnTabs(game.id);
  const sketches = useNoteSketches(id);
  const actions = useEntryActions(all ?? []);
  const saved = all && (all.find((entry) => entry.id === id) ?? null);
  // Messages name what was changed, and they stay after this page.
  const unnamed = (step: Step): Step => (saved?.hidden.includes('steps') ? { ...step, text: 'Step' } : step);
  return (
    <ReadRecord
      {...props}
      game={game}
      kind="entry"
      saved={people && places && tabs ? saved : undefined}
      read={(entry) => readEntry(entry, all ?? [])}
      toFile={(entry) =>
        entryDocument(entry, {
          all: all ?? [],
          tabs: tabs ?? [],
          gameTitle: game.title,
          drawings: entry.hidden.length > 0 ? [] : sketches?.map(({ sketch }) => toSvg(sketch, printColors)),
        })
      }
      onEdit={() => writeEntry({ id: game.id, entry: id })}>
      {(entry, reading, isWhole) => (
        <>
          <Panel main label={nameOfKind(entry, tabs!)} note={describeDay(entry.createdAt, now)}>
            {actions.failed && <AppText tone="danger">That didn&apos;t save. Try again.</AppText>}
            <View style={{ flexDirection: 'row' }}>
              {entry.kind === 'todo' && (
                <Check
                  done={Boolean(entry.doneAt)}
                  label={`${doneWord(entry)}: ${titleOf(entry.text)}`}
                  onPress={() => void actions.toggle(saved!)}
                />
              )}
              <View
                style={{
                  flex: 1,
                  gap: 10,
                  paddingTop: entry.kind === 'todo' ? 12 : 0,
                }}>
                <Passages {...reading} gameId={game.id} />
              </View>
            </View>
            <EntryTools
              entry={entry}
              onToggle={() => void actions.toggle(saved!)}
              onCount={(amount) => void actions.count(saved!, amount)}
              onStep={(step) => void actions.toggleStep(unnamed(step))}
              onOrder={(order, moved) => void actions.orderSteps(entry, order, unnamed(moved))}
              onRemoveStep={(step) => void actions.remove(unnamed(step))}
            />
          </Panel>
          <Uses entry={entry} all={all!} people={people!} places={places!} />
          {/* Pictures and links can tell what is hidden. */}
          {isWhole && (
            <>
              <SketchList gameId={game.id} entryId={id} />
              <OnTheMap gameId={game.id} kind="entry" id={id} />
              <PhotoList gameId={game.id} owner={{ personId: null, placeId: null, entryId: id }} />
              <LinksAbout game={game} owner={{ personId: null, placeId: null, entryId: id }} />
            </>
          )}
          {entry.kind !== 'todo' && (
            <Button
              label="Make a to-do from this"
              kind="quiet"
              onPress={() => writeEntry({ id: game.id, source: id })}
            />
          )}
          {wordsToSearch(game.title, saved!) && (
            <Button
              label="Search web"
              kind="quiet"
              onPress={() =>
                router.push({ pathname: '/game/[id]/web-search', params: { id: game.id, entry: id } })
              }
            />
          )}
          <HideButton kind="entry" record={saved!} />
          <Button label="Delete" kind="quiet" onPress={() => void actions.remove(saved!)} />
        </>
      )}
    </ReadRecord>
  );
}

/** What it may be good for, and then what it goes with. What is in the first isn't said again in the second. */
function Uses(props: Omit<AboutProps, 'tried'>) {
  const tries = useTrySuggestions(props.entry, props.all);
  return (
    <>
      <TryHere entry={props.entry} all={props.all} tries={tries} />
      <About {...props} tried={tries.notes} />
    </>
  );
}

type AboutProps = {
  /** Notes that are listed above already. */
  tried: Entry[];
  entry: Entry;
  all: Entry[];
  people: Person[];
  places: Place[];
};

/** Where and who it is about, and the notes and to-dos that go with it. Each one opens. */
function About({ entry, all, people, places, tried }: AboutProps) {
  const { gameId, placeId, otherPlaceIds, stage, needsReturn, aliases } = entry;
  // Everything this is linked to, in both directions: what it needs, and what needs it.
  const placeIds = [...new Set([placeId, ...otherPlaceIds])].filter(
    (id): id is string => id !== null && places.some((place) => place.id === id),
  );
  const who = people.filter(({ id }) => entry.personIds.includes(id));
  const parent = all.filter(({ id }) => id === entry.parentId);
  const others: [string, Entry[]][] = [
    ['The to-do it is a step of', parent],
    [
      entry.kind === 'todo' ? 'The note it came from' : 'It needs this',
      all.filter(({ id }) => (entry.kind === 'todo' ? isFrom(entry, id) : entry.discoveryIds.includes(id))),
    ],
    ['What it’s about', all.filter(({ id }) => isAbout(entry, id))],
    ['Note about this', all.filter((other) => isAbout(other, entry.id))],
    ['Needs this', linkedElsewhere(entry, all, tried)],
    ['To-do from this note', all.filter((other) => other.kind === 'todo' && isFrom(other, entry.id))],
  ];
  const linked = others.flatMap(([about, list]) => list.map((other) => ({ about, other })));
  const status = [
    !entry.doneAt && stage && stages[stage],
    entry.pinned && 'Pinned to the top',
    needsReturn && 'You want to go back',
  ].filter((words) => typeof words === 'string');
  if (placeIds.length + who.length + linked.length + status.length + aliases.length === 0 && !entry.place)
    return null;
  return (
    <Panel label="About it">
      {status.length > 0 && <AppText>{status.join(' · ')}</AppText>}
      {aliases.length > 0 && <Fact label="Also called" value={aliases.join(', ')} />}
      {placeIds.length === 0 && entry.place && <Fact label="Place" value={entry.place} />}
      {placeIds.map((id) => (
        <LinkRow
          key={id}
          label={placePath(id, places) ?? ''}
          about="Place"
          onPress={() => openPlace(gameId, id)}
        />
      ))}
      {who.map(({ id, name, kind }) => (
        <LinkRow
          key={id}
          label={name}
          about={kind === 'group' ? 'Group' : 'Character'}
          onPress={() => openPerson(gameId, id)}
        />
      ))}
      {linked.map(({ about, other }) => (
        <LinkRow
          key={`${about}/${other.id}`}
          label={toWords(other.text)}
          about={about}
          onPress={() => openRead({ id: gameId, entry: other.id })}
        />
      ))}
    </Panel>
  );
}
