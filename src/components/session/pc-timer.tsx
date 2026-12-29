/** The part of the Timer page that only the PC version has, and what keeps the timer in step with the game that runs. */
import { router, usePathname } from 'expo-router';
import { useEffect, useEffectEvent, useState, useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  describeWatch,
  minutesOf,
  usualRules,
  waits,
  whyWords,
  type LeftOut,
} from '@/domain/sessions/play-watch';
import { describePlayTime } from '@/domain/sessions/session';
import { useJournal } from '@/state/journal-context';
import { followPlay, playWatch, type Follower } from '@/state/play-watch';
import { mainPages } from '@/config/main-tabs';
import { space } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Dropdown } from '@/components/ui/dropdown';
import { Panel } from '@/components/page/panel';
import { SwitchRow } from '@/components/ui/switch-row';
import { useUndo } from '@/components/ui/undo';

const isTyping = () => ['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName ?? '');

let follower: Follower | null = null;
const waiting = new Set<() => void>();
const setFollower = (next: Follower | null) => {
  follower = next;
  for (const tell of waiting) tell();
};
const onFollower = (tell: () => void) => {
  waiting.add(tell);
  return () => void waiting.delete(tell);
};

/** Keeps the timer in step with the games on this PC while the app is open. Draws nothing. */
export function PlayWatcher() {
  const journal = useJournal();
  const offer = useUndo();
  const path = usePathname();
  /** Its notes are there on a second screen. Never while the player is in the middle of something. */
  const show = useEffectEvent((id: string) => {
    const page = `/game/${id}` as const;
    if (path === page) return;
    if (mainPages.includes(path) && !isTyping()) router.push(page);
    else if (/^\/game\/[^/]+$/.test(path) && !isTyping()) router.replace(page);
  });
  useEffect(() => {
    if (!playWatch) return;
    const next = followPlay(journal, playWatch, offer, (id) => show(id));
    setFollower(next);
    return () => {
      next.stop();
      setFollower(null);
    };
  }, [journal, offer]);
  return null;
}

/** The part of the Timer page that only the PC version has. */
export function PcTimerPanels() {
  const current = useSyncExternalStore(onFollower, () => follower);
  return current && <Panels follower={current} />;
}

const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

function Panels({ follower: { subscribe, read, change, notAGame, giveBack } }: { follower: Follower }) {
  const { status, settings, leftOut } = useSyncExternalStore(subscribe, read);
  const [picked, setPicked] = useState<string | null>(null);
  if (!settings) return null;

  const games = Object.entries(settings.games).filter(([, { isGame }]) => isGame);
  const key = [picked, status?.game?.key, games[0]?.[0]].find((id) => id && settings.games[id]?.isGame);
  const game = key ? settings.games[key] : null;
  const setRules = (rules: Partial<typeof usualRules>) =>
    void change((all) => {
      const before = all.games[key!];
      return { ...all, games: { ...all.games, [key!]: { ...before, rules: { ...before.rules, ...rules } } } };
    });
  const unknown = status?.game ? null : status?.unknown;
  const isNew = unknown && !(unknown.key in settings.games);
  return (
    <>
      <Panel label="Games on this PC">
        <View>
          <SwitchRow
            label="Time the games I play here"
            on={settings.isOn}
            onChange={(isOn) => void change((all) => ({ ...all, isOn }))}
          />
          {settings.isOn && (
            <SwitchRow
              label="Open its page when I start playing"
              hint="So your notes are ready, such as on a second screen. The game stays in front."
              on={settings.opens !== false}
              onChange={(opens) => void change((all) => ({ ...all, opens }))}
            />
          )}
          {settings.isOn && (
            <SwitchRow
              label="Start together with the game"
              hint="Without it, the timer waits for Start session."
              on={settings.starts}
              onChange={(starts) => void change((all) => ({ ...all, starts }))}
            />
          )}
        </View>
        {settings.isOn && status && (
          <AppText accessibilityLiveRegion="polite">{describeWatch(status)}</AppText>
        )}
        {settings.isOn && isNew && (
          <View style={styles.part}>
            <AppText variant="small">{`Is ${unknown.name} a game? It was in front a moment ago.`}</AppText>
            <Button
              label="Yes, time it"
              kind="quiet"
              small
              onPress={() =>
                void change((all) => ({
                  ...all,
                  games: {
                    ...all.games,
                    [unknown.key]: { name: unknown.name, isGame: true, rules: usualRules, journalId: null },
                  },
                }))
              }
            />
          </View>
        )}
        <AppText variant="small">
          It only looks from outside the game: which window is in front, and whether a key, the mouse or a
          controller was used, never which key.
        </AppText>
      </Panel>
      {settings.isOn && leftOut.length > 0 && (
        <Panel label="Left out this session" list={leftOut.length}>
          {leftOut.map((part) => (
            <Part
              key={part.from}
              part={part}
              now={status?.at ?? part.from}
              onGiveBack={() => void giveBack(part)}
            />
          ))}
        </Panel>
      )}
      {settings.isOn && key && game && (
        <Panel label="When it pauses">
          {games.length > 1 && (
            <Dropdown
              label="Game"
              options={games.map(([id, { name }]) => ({ id, label: name }))}
              value={key}
              onChange={setPicked}
            />
          )}
          <Dropdown
            label={games.length > 1 ? 'Pause after' : `Pause ${game.name} after`}
            options={waits}
            value={waits.find(({ id }) => Number(id) === game.rules.wait)?.id ?? '60'}
            onChange={(id) => setRules({ wait: Number(id) })}
          />
          <SwitchRow
            label="Stay on during cutscenes"
            hint="Looks at how much the picture changes"
            on={game.rules.looks}
            onChange={(looks) => setRules({ looks })}
          />
          <AppText variant="small">
            {game.rules.looks
              ? 'While your hands are off, it compares tiny gray copies of the picture, 64 by 36 dots. Something new keeps the timer on, and a menu that stands still or repeats itself pauses it. The copies are never saved or sent.'
              : 'It pauses when nothing was touched for that long, also during a cutscene.'}
          </AppText>
          <Button label="This isn't a game" kind="quiet" small onPress={() => void notAGame(key)} />
        </Panel>
      )}
    </>
  );
}

function Part({ part, now, onGiveBack }: { part: LeftOut; now: number; onGiveBack: () => void }) {
  const minutes = Math.round(minutesOf(part, now));
  const time = minutes < 1 ? 'under a minute' : describePlayTime(minutes);
  return (
    <View style={styles.row}>
      <View style={styles.words}>
        <AppText>{`${clock(part.from)} to ${part.until ? clock(part.until) : 'now'}`}</AppText>
        <AppText variant="small">{`${time}, ${whyWords[part.why]}`}</AppText>
      </View>
      <Button
        label="I was playing"
        accessibilityLabel={`I was playing. Add ${time}`}
        kind="quiet"
        small
        onPress={onGiveBack}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  part: { gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 44 },
  words: { flex: 1 },
});
