/** What should I play? */

import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { BackLink } from '@/components/tabs/back-link';
import { Button } from '@/components/ui/button';
import { Choices } from '@/components/ui/choices';
import { Cover } from '@/components/pictures/cover';
import { Dropdown } from '@/components/ui/dropdown';
import { describeGame, openGame } from '@/components/library/game-card';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { filterMark } from '@/components/library/status-tag';
import { genres, type Game, type Genre } from '@/domain/games/game';
import {
  anyGame,
  candidates,
  pickOne,
  pickSources,
  reasonsFor,
  type PickRules,
  type PickSource,
} from '@/domain/games/pick';
import { buzz } from '@/state/haptics';
import { useJournal } from '@/state/journal-context';
import { useDescription, useGames } from '@/state/records';
import { useToday } from '@/state/today';
import { space } from '@/theme';

/** Picks a game by chance, from the ones the player still wants to get to. */
export default function PickScreen() {
  const { games: journal } = useJournal();
  const games = useGames();
  const now = useToday();
  const { source } = useLocalSearchParams<{ source?: string }>();
  const [rules, setRules] = useState<PickRules>({
    ...anyGame,
    source: source && source in pickSources ? (source as PickSource) : null,
  });
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const about = useDescription(pickedId ?? '');
  if (!games) return <Screen />;

  // Games that fit all of the choices. The choices offered below come from the games there are.
  const possible = candidates(games, rules);
  // Read from the list, so a change to the game shows here too.
  const picked = possible.find(({ id }) => id === pickedId) ?? null;
  const inPlay = candidates(games, { ...anyGame, source: rules.source });
  const ownGenres = (Object.keys(genres) as Genre[]).filter((id) => inPlay.some(({ genre }) => genre === id));
  const platforms = [
    ...new Set(inPlay.map(({ platform }) => platform).filter((name) => name !== null)),
  ].sort();
  const change = (next: Partial<PickRules>) => setRules({ ...rules, ...next });
  const pick = () => {
    buzz('tick');
    setPickedId(pickOne(possible, Math.random(), pickedId ?? undefined)?.id ?? null);
  };
  const line = ({ id }: Game) => {
    setFailed(false);
    journal.setQueued(id, true).catch(() => setFailed(true));
  };

  return (
    <Screen>
      <BackLink onPress={() => leavePage('/')} />
      <AppText variant="screenTitle">What should I play?</AppText>

      {picked && (
        <Panel main label="How about">
          <View style={styles.picked} accessibilityLiveRegion="polite">
            <View style={styles.cover}>
              <Cover game={picked} />
            </View>
            <View style={styles.words}>
              <AppText variant="cardTitle">{picked.title}</AppText>
              <AppText variant="small">{describeGame(picked, now)}</AppText>
              {Boolean(about) && (
                <AppText variant="small" tone="text" numberOfLines={5}>
                  {about}
                </AppText>
              )}
              {reasonsFor(picked, now).map((reason) => (
                <AppText key={reason}>{reason}</AppText>
              ))}
            </View>
          </View>
          {failed && <AppText tone="danger">That didn&apos;t save. Try again.</AppText>}
          <Button label="Open it" onPress={() => openGame(picked.id)} />
          {picked.queuePosition === null && (
            <Button label="Add to Up next" kind="quiet" onPress={() => line(picked)} />
          )}
        </Panel>
      )}

      {possible.length > 0 ? (
        <Button
          label={picked ? 'Pick another' : 'Pick for me'}
          kind={picked ? 'quiet' : 'primary'}
          disabled={picked !== null && possible.length === 1}
          onPress={pick}
        />
      ) : (
        <AppText tone="textMuted">
          {inPlay.length > 0
            ? 'No game fits all of that. Try another genre or platform.'
            : rules.source
              ? `Nothing under ${pickSources[rules.source]}. Try Any of these.`
              : 'Nothing to pick from yet. Add a game you want to get to, or put one on hold.'}
        </AppText>
      )}

      <Panel label="Pick from" note={possible.length === 1 ? '1 game' : `${possible.length} games`}>
        <Choices
          label="Games"
          none="Any of these"
          options={pickSources}
          markFor={filterMark}
          value={rules.source}
          onChange={(source) => setRules({ ...anyGame, source })}
        />
        {(ownGenres.length > 1 || platforms.length > 1) && (
          <View style={styles.lists}>
            {ownGenres.length > 1 && (
              <Dropdown
                label="Genre"
                options={[
                  { id: '', label: 'Any' },
                  ...ownGenres.map((id) => ({ id: id as string, label: genres[id] })),
                ]}
                value={rules.genre ?? ''}
                onChange={(genre) => change({ genre: (genre as Genre) || null })}
              />
            )}
            {platforms.length > 1 && (
              <Dropdown
                label="On"
                options={[{ id: '', label: 'Any' }, ...platforms.map((id) => ({ id, label: id }))]}
                value={rules.platform ?? ''}
                onChange={(platform) => change({ platform: platform || null })}
              />
            )}
          </View>
        )}
        <AppText variant="small">
          High priority games come up more often. Games you want to buy are left out.
        </AppText>
      </Panel>
    </Screen>
  );
}

const styles = StyleSheet.create({
  picked: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  cover: { width: 110 },
  words: { flexGrow: 1, flexShrink: 1, flexBasis: 150, gap: space.xs },
  lists: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
