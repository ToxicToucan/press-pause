/** Search. */

import { router, useLocalSearchParams } from 'expo-router';
import { openBrowserAsync } from 'expo-web-browser';
import { useDeferredValue, useState } from 'react';
import { View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { BackLink } from '@/components/tabs/back-link';
import { Button } from '@/components/ui/button';
import { openGuide } from '@/components/guides/guide-routes';
import { Chip, Chips } from '@/components/ui/chip';
import { Field } from '@/components/writing/field';
import { describeGame, openGame } from '@/components/library/game-card';
import { LinkRow } from '@/components/ui/link-row';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import {
  openMap,
  openPart,
  openPerson,
  openPlace,
  openRead,
  openUnfiled,
} from '@/components/journal/game-routes';
import { mainTabs } from '@/config/main-tabs';
import { describeDay } from '@/domain/basics/dates';
import { findPages } from '@/domain/app/app-pages';
import { pageKey } from '@/domain/writing/notepad';
import { lately, search, type RecordKind, type SearchHit } from '@/domain/journal/search';
import { useGames, useSearchRecords } from '@/state/records';
import { hasLookup } from '@/state/lookup';
import { canSync } from '@/state/sync/sync';
import { useToday } from '@/state/today';

const sections: [RecordKind, string][] = [
  ['game', 'Games'],
  ['entry', 'Journal'],
  ['person', 'Characters'],
  ['place', 'Places'],
  ['map', 'Maps'],
  ['connection', 'Connections'],
  ['achievement', 'Achievements'],
  ['photo', 'Photos'],
  ['event', 'Events'],
  ['review', 'Thoughts'],
  ['script', 'Scripts'],
  ['session', 'Stopping points'],
  ['link', 'Links'],
  ['collection', 'Collections'],
  ['thought', mainTabs.inbox],
];

const shownAtFirst = 5;
const shownLately = 6;
/** Drawing thousands of rows at once would stop the phone. */
const step = 100;

/** One of them, for a list with all kinds in it. */
const names: Partial<Record<RecordKind, string>> = {
  person: 'Character',
  place: 'Place',
  map: 'Map',
  review: 'Thoughts',
};

/** What has a page in Notepad mode opens there when the search began there. */
function openInNotepad({ kind, id, gameId }: SearchHit): boolean {
  const isPage = (kind === 'entry' || kind === 'person' || kind === 'place' || kind === 'script') && gameId;
  if (!isPage && kind !== 'thought' && kind !== 'game') return false;
  const page = kind === 'game' ? undefined : pageKey({ kind, id });
  router.dismissTo({ pathname: '/notepad', params: { game: gameId ?? undefined, page, tab: undefined } });
  return true;
}

/** Opens what was found on its own page. Each kind of thing has another one. */
function open({ kind, id, gameId, texts, isGuide }: SearchHit) {
  if (kind === 'collection') return router.push({ pathname: '/collection', params: { id } });
  if (kind === 'thought') return openUnfiled(id);
  if (!gameId) return;
  if (kind === 'game') openGame(gameId);
  else if (kind === 'entry') openRead({ id: gameId, entry: id });
  else if (kind === 'person') openPerson(gameId, id);
  else if (kind === 'place') openPlace(gameId, id);
  else if (kind === 'map') openMap(gameId, id);
  else if (kind === 'connection') openRead({ id: gameId, connection: id });
  else if (kind === 'achievement') openRead({ id: gameId, achievement: id });
  else if (kind === 'photo') router.push({ pathname: '/game/[id]/photo', params: { id: gameId, photo: id } });
  else if (kind === 'event') openRead({ id: gameId, event: id });
  else if (kind === 'review') openRead({ id: gameId, thought: id });
  else if (kind === 'script') openPart(gameId, id);
  else if (kind === 'session') openRead({ id: gameId, session: id });
  else if (isGuide) openGuide(gameId, id);
  else if (texts[0]) void openBrowserAsync(texts[0]).catch(() => undefined);
  else router.push({ pathname: '/game/[id]/link', params: { id: gameId, link: id } });
}

/** Looks through the whole journal, or one game's part of it. */
export default function SearchScreen() {
  const { game: gameId, pad } = useLocalSearchParams<{ game?: string; pad?: 'yes' }>();
  const records = useSearchRecords();
  const games = useGames();
  const now = useToday();
  const [typed, setTyped] = useState('');
  const [onlyThis, setOnlyThis] = useState(Boolean(gameId));
  /** Showing more of one kind, and how many. */
  const [more, setMore] = useState<{ kind: RecordKind; count: number } | null>(null);
  // Typing stays quick while a large journal is looked through.
  const words = useDeferredValue(typed);

  const gameOf = (id: string | null) => games?.find((game) => game.id === id);
  const titleOf = (id: string | null) => gameOf(id)?.title;
  /** What a game is on and where it stands, or which game the rest belongs to. */
  const detailOf = ({ kind, id, gameId: of }: SearchHit) => {
    const game = kind === 'game' ? gameOf(id) : undefined;
    if (game) return describeGame(game, now);
    return onlyThis && gameId ? null : titleOf(of);
  };
  const thisGame = titleOf(gameId ?? null);
  const inReach = (records ?? []).filter((record) => !onlyThis || !gameId || record.gameId === gameId);
  const hits = search(inReach, words);
  // Most of the time it is something from a moment ago, so nothing has to be typed for that.
  const recent = words.trim() === '' ? lately(inReach, shownLately) : [];
  // Pages of the app, such as the lock, for someone who looks for one here.
  const pages =
    onlyThis && gameId
      ? []
      : findPages(words).filter(
          ({ path }) => (canSync || path !== '/sync') && (hasLookup || path !== '/descriptions'),
        );
  return (
    <Screen>
      <BackLink onPress={() => leavePage('/')} />
      <AppText variant="screenTitle">Search</AppText>
      <Field
        label="Search your journal"
        hideLabel
        autoFocus
        returnKeyType="search"
        clearButtonMode="always"
        placeholder="A game, a name, a place, any word"
        value={typed}
        onChangeText={(text) => {
          setTyped(text);
          setMore(null);
        }}
      />
      {thisGame && (
        <Chips accessibilityRole="radiogroup">
          <Chip role="radio" label={thisGame} selected={onlyThis} onPress={() => setOnlyThis(true)} />
          <Chip role="radio" label="All games" selected={!onlyThis} onPress={() => setOnlyThis(false)} />
        </Chips>
      )}
      {recent.length > 0 && (
        <Panel list={recent.length} label="Lately">
          <View>
            {recent.map((hit) => (
              <LinkRow
                key={hit.id}
                label={hit.title}
                about={[names[hit.kind], detailOf(hit), describeDay(hit.at, now)].filter(Boolean).join(' · ')}
                onPress={() => (pad && openInNotepad(hit)) || open(hit)}
              />
            ))}
          </View>
        </Panel>
      )}
      {records && hits.length === 0 && pages.length === 0 && (
        <Panel label={words.trim() === '' ? 'What it finds' : 'Results'}>
          <AppText tone="textMuted" accessibilityLiveRegion="polite">
            {words.trim() === ''
              ? 'Finds games, notes, to-dos, characters, places and anything else you wrote. Settings too, such as lock or theme.'
              : 'Nothing with those words.'}
          </AppText>
        </Panel>
      )}
      {sections.map(([kind, label]) => {
        const found = hits.filter((hit) => hit.kind === kind);
        if (found.length === 0) return null;
        const count = more?.kind === kind ? more.count : shownAtFirst;
        const shown = found.slice(0, count);
        const left = found.length - shown.length;
        return (
          <Panel list={shown.length} key={kind} label={label} note={String(found.length)}>
            <View>
              {shown.map((hit) => (
                <LinkRow
                  key={hit.id}
                  label={hit.title}
                  about={[hit.because, detailOf(hit)].filter(Boolean).join(' · ')}
                  onPress={() => (pad && openInNotepad(hit)) || open(hit)}
                />
              ))}
            </View>
            {left > 0 && (
              <Button
                label={left > step ? `Show ${step} more` : `Show all ${found.length}`}
                kind="quiet"
                onPress={() => setMore({ kind, count: left > step ? shown.length + step : Infinity })}
              />
            )}
          </Panel>
        );
      })}
      {pages.length > 0 && (
        <Panel label="In the app" note={String(pages.length)}>
          <View>
            {pages.map(({ path, label }) => (
              <LinkRow key={path} label={label} onPress={() => router.push(path)} />
            ))}
          </View>
        </Panel>
      )}
    </Screen>
  );
}
