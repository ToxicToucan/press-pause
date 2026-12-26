import { router, useLocalSearchParams } from 'expo-router';
import { openBrowserAsync } from 'expo-web-browser';
import { useDeferredValue, useState } from 'react';
import { View } from 'react-native';

import { writeAchievement } from '@/components/achievements';
import { AppText } from '@/components/app-text';
import { BackLink } from '@/components/back-link';
import { Button } from '@/components/button';
import { Chip, Chips } from '@/components/chip';
import { writeEntry } from '@/components/entries';
import { Field } from '@/components/field';
import { openGame } from '@/components/game-card';
import { LinkRow } from '@/components/link-row';
import { Panel } from '@/components/panel';
import { Screen } from '@/components/screen';
import { writeStop } from '@/components/session-list';
import { openMap, openPerson, openPlace, writeConnection, writeThought } from '@/components/world-links';
import { mainTabs } from '@/config/main-tabs';
import { findPages } from '@/domain/app-pages';
import { search, type RecordKind, type SearchHit } from '@/domain/search';
import { useGames, useSearchRecords } from '@/state/journal-provider';

const sections: [RecordKind, string][] = [
  ['game', 'Games'],
  ['entry', 'Journal'],
  ['person', 'Characters'],
  ['place', 'Places'],
  ['map', 'Maps'],
  ['connection', 'Connections'],
  ['achievement', 'Achievements'],
  ['review', 'Thoughts'],
  ['session', 'Stopping points'],
  ['link', 'Links'],
  ['collection', 'Collections'],
  ['thought', mainTabs.inbox],
];

const shownAtFirst = 5;

function open({ kind, id, gameId, texts }: SearchHit) {
  if (kind === 'collection') return router.push({ pathname: '/collection', params: { id } });
  if (kind === 'thought') return router.dismissTo('/inbox');
  if (!gameId) return;
  if (kind === 'game') openGame(gameId);
  else if (kind === 'entry') writeEntry({ id: gameId, entry: id });
  else if (kind === 'person') openPerson(gameId, id);
  else if (kind === 'place') openPlace(gameId, id);
  else if (kind === 'map') openMap(gameId, id);
  else if (kind === 'connection') writeConnection(gameId, { connection: id });
  else if (kind === 'achievement') writeAchievement(gameId, id);
  else if (kind === 'review') writeThought(gameId, id);
  else if (kind === 'session') writeStop(gameId, id);
  else if (texts[0]) void openBrowserAsync(texts[0]).catch(() => undefined);
  else router.push({ pathname: '/game/[id]/link', params: { id: gameId, link: id } });
}

/** Looks through the whole journal, or one game's part of it. */
export default function SearchScreen() {
  const { game: gameId } = useLocalSearchParams<{ game?: string }>();
  const records = useSearchRecords();
  const games = useGames();
  const [typed, setTyped] = useState('');
  const [onlyThis, setOnlyThis] = useState(Boolean(gameId));
  const [showAll, setShowAll] = useState<RecordKind | null>(null);
  // Typing stays quick while a large journal is looked through.
  const words = useDeferredValue(typed);

  const titleOf = (id: string | null) => games?.find((game) => game.id === id)?.title;
  const thisGame = titleOf(gameId ?? null);
  const hits = search(
    (records ?? []).filter((record) => !onlyThis || !gameId || record.gameId === gameId),
    words,
  );
  // Pages of the app, such as the lock, for someone who looks for one here.
  const pages = onlyThis && gameId ? [] : findPages(words);
  return (
    <Screen>
      <BackLink onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      <AppText variant="screenTitle">Search</AppText>
      <Field
        label="Search your journal"
        hideLabel
        autoFocus
        returnKeyType="search"
        clearButtonMode="while-editing"
        placeholder="A game, a name, a place, any word"
        value={typed}
        onChangeText={(text) => {
          setTyped(text);
          setShowAll(null);
        }}
      />
      {thisGame && (
        <Chips accessibilityRole="radiogroup">
          <Chip role="radio" label={thisGame} selected={onlyThis} onPress={() => setOnlyThis(true)} />
          <Chip role="radio" label="All games" selected={!onlyThis} onPress={() => setOnlyThis(false)} />
        </Chips>
      )}
      {records && hits.length === 0 && pages.length === 0 && (
        <Panel label="Results">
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
        const shown = showAll === kind ? found : found.slice(0, shownAtFirst);
        return (
          <Panel list={shown.length} key={kind} label={label} note={String(found.length)}>
            <View>
              {shown.map((hit) => (
                <LinkRow
                  key={hit.id}
                  label={hit.title}
                  about={[hit.because, kind !== 'game' && !(onlyThis && gameId) && titleOf(hit.gameId)]
                    .filter(Boolean)
                    .join(' · ')}
                  onPress={() => open(hit)}
                />
              ))}
            </View>
            {shown.length < found.length && (
              <Button label={`Show all ${found.length}`} kind="quiet" onPress={() => setShowAll(kind)} />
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
