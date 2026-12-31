/** Looks up what all games without a description are about, one after another. */

import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { countGames } from '@/domain/games/year';
import { leavePage } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { BackLink } from '@/components/tabs/back-link';
import { Button } from '@/components/ui/button';
import { LinkRow } from '@/components/ui/link-row';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { useShowMore } from '@/components/ui/use-show-more';
import type { Game } from '@/domain/games/game';
import { useJournal } from '@/state/journal-context';
import { describeWait, getDescriptions, hasLookup, type Description } from '@/state/lookup';
import { useUndescribed } from '@/state/records';

const shownAtFirst = 20;
/** Tells this page's wish to stay awake from any other. */
const awake = 'descriptions';

/** The iPhone would lock after a moment without a touch, and stop the app. */
function StayAwake() {
  // A browser may refuse, and the lookup works without it.
  useEffect(() => {
    const isAwake = activateKeepAwakeAsync(awake);
    isAwake.catch(() => undefined);
    return () => void isAwake.then(() => deactivateKeepAwake(awake)).catch(() => undefined);
  }, []);
  return null;
}

/** Games that the player has to finish by hand. Each opens the page to do it on. */
function Leftovers({ label, about, games }: { label: string; about: string; games: Game[] }) {
  const { shown, moreLabel, showMore } = useShowMore(shownAtFirst)(games);
  if (games.length === 0) return null;
  return (
    <Panel label={label} note={String(games.length)} list={shown.length}>
      <AppText variant="small">{about}</AppText>
      <View>
        {shown.map(({ id, title, platform, releaseYear }) => (
          <LinkRow
            key={id}
            label={title}
            about={[platform, releaseYear].filter(Boolean).join(' · ')}
            onPress={() => router.push({ pathname: '/game/[id]/edit', params: { id } })}
          />
        ))}
      </View>
      {moreLabel && <Button label={moreLabel} kind="quiet" onPress={showMore} />}
    </Panel>
  );
}

/** Looks up a description for every game without one, one game after the other. It can be stopped halfway. */
export default function DescriptionsScreen() {
  const journal = useJournal();
  const missing = useUndescribed();
  const [step, setStep] = useState<{ title: string; at: number; of: number } | null>(null);
  const [answers, setAnswers] = useState<ReadonlyMap<string, Description>>(new Map());
  const [failed, setFailed] = useState(false);
  const work = useRef<AbortController | null>(null);
  // Leaving the page stops it. What was found is saved already.
  useEffect(() => () => work.current?.abort(), []);
  if (!missing) return <Screen />;

  // Games that were asked about already aren't asked about again, also when nothing was found.
  const waiting = missing.filter(({ id }) => !answers.has(id));
  const left = (answer: Description) => missing.filter(({ id }) => answers.get(id) === answer);
  const filled = [...answers.values()].filter((answer) => answer === 'saved').length;

  const start = async () => {
    if (work.current) return;
    const stop = new AbortController();
    work.current = stop;
    setFailed(false);
    try {
      await getDescriptions(journal, waiting, stop.signal, {
        start: ({ title }, at) => setStep({ title, at: at + 1, of: waiting.length }),
        done: ({ id }, answer) => setAnswers((before) => new Map(before).set(id, answer)),
      });
    } catch {
      if (!stop.signal.aborted) setFailed(true);
    } finally {
      work.current = null;
      setStep(null);
    }
  };

  return (
    <Screen>
      <BackLink onPress={() => leavePage('/more')} />
      <AppText variant="screenTitle">Descriptions</AppText>
      <Panel main label="Fill them in">
        {failed && (
          <AppText tone="danger" accessibilityLiveRegion="polite">
            The lookup isn&apos;t answering right now. What it found is saved. Try again later.
          </AppText>
        )}
        {filled > 0 && (
          <AppText bold accessibilityLiveRegion={step ? 'none' : 'polite'}>
            {`Filled in ${countGames(filled)}.`}
          </AppText>
        )}
        {step ? (
          <>
            <StayAwake />
            <AppText>{`Looking up ${step.at} of ${step.of}: ${step.title}`}</AppText>
            <AppText variant="small">
              Keep this page open. If you leave, it stops, and what it found stays.
            </AppText>
            <Button label="Stop" kind="quiet" onPress={() => work.current?.abort()} />
          </>
        ) : waiting.length > 0 && hasLookup ? (
          <>
            <AppText>
              {`${countGames(waiting.length)} ${waiting.length === 1 ? 'has' : 'have'} no description. The app can look up what they are about, who made them and how many can play. What you wrote stays as it is.`}
            </AppText>
            <Button
              label={`Look up ${countGames(waiting.length)}`}
              accessibilityHint="Sends their titles to find what they are about"
              onPress={() => void start()}
            />
            <AppText variant="small">
              {`This takes ${describeWait(waiting.length)}, because the lookup only takes so many games a minute.`}
            </AppText>
          </>
        ) : (
          missing.length === 0 && <AppText>All your games have a description.</AppText>
        )}
      </Panel>
      <Leftovers
        label="Which one is it?"
        about="The lookup couldn’t tell these for sure. Open one, tap Look it up and pick yours."
        games={left('unsure')}
      />
      <Leftovers
        label="No description"
        about="IGDB has none for these. You can write your own."
        games={left('none')}
      />
    </Screen>
  );
}
