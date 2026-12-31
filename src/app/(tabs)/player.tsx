/** The pixel player, with level and badges. */

import { router } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Panel } from '@/components/page/panel';
import { PixelEmoji } from '@/components/ui/pixel-emoji';
import { LevelBar, PlayerRoom } from '@/components/player/player-picture';
import { Screen } from '@/components/page/screen';
import { useSwitchSetting } from '@/components/ui/use-switch-setting';
import { mainTabs } from '@/config/main-tabs';
import { badges, countFinished, describeNext, headStart, levelFor } from '@/domain/app/player';
import { useJournal } from '@/state/journal-context';
import { usePlayerOn, useProfileName } from '@/state/preferences';
import { usePlayerRecord } from '@/state/records';
import { space, useTheme } from '@/theme';

/** The pixel player at home, with their level and badges. */
export default function PlayerScreen() {
  const { player } = useJournal();
  const isOn = usePlayerOn();
  const record = usePlayerRecord();
  const name = useProfileName();
  const turn = useSwitchSetting();
  // What was earned is kept from the first time it shows. Failing only means that it is tried again.
  useEffect(() => {
    if (record && isOn) player.keepBadges().catch(() => undefined);
  }, [player, record, isOn]);

  if (!isOn) {
    return (
      <Screen>
        <AppText variant="screenTitle">{mainTabs.player}</AppText>
        <Panel main label="Turned off">
          <AppText>Your player, levels and badges are off. Finished games still count.</AppText>
          <Button label="Turn on" onPress={() => turn('player', true)} />
        </Panel>
      </Screen>
    );
  }
  // Finished games decide the level. Badges that were earned come first, and the others show what is left.
  const count = record ? countFinished(record.finished) : 0;
  const { level } = levelFor(count);
  const earned = badges.filter(({ id }) => record?.earned.includes(id));
  const rest = badges.filter((badge) => !earned.includes(badge));
  return (
    <Screen>
      <AppText variant="screenTitle">{mainTabs.player}</AppText>
      {record && (
        <>
          <Panel main label={`Level ${level}`} note={`${count} finished`} fills={false}>
            <PlayerRoom />
            {name ? <AppText variant="cardTitle">{name}</AppText> : null}
            <LevelBar count={count} />
            <AppText>{describeNext(count)}</AppText>
            {record.finished.before > headStart && (
              <AppText variant="small">
                {`Games you finished before adding them count up to ${headStart}.`}
              </AppText>
            )}
            <Button label="Change name and look" kind="quiet" onPress={() => router.push('/player-look')} />
          </Panel>
          <Panel label="Badges" note={`${earned.length} of ${badges.length}`} fills={false}>
            <View style={styles.badges}>
              {[...earned, ...rest].map((badge) => (
                <BadgeRow key={badge.id} badge={badge} isEarned={earned.includes(badge)} />
              ))}
            </View>
          </Panel>
        </>
      )}
    </Screen>
  );
}

// A cloth patch with cut corners.
const patch = 'M3 0h18v1h1v1h1v1h1v18h-1v1h-1v1h-1v1H3v-1H2v-1H1v-1H0V3h1V2h1V1h1z';

/** One badge. One that isn't earned yet is drawn faint, with what it takes to get it. */
function BadgeRow({ badge, isEarned }: { badge: (typeof badges)[number]; isEarned: boolean }) {
  const { colors, status } = useTheme();
  const { fill, ink } = status[badge.color];
  return (
    <View
      style={styles.badge}
      accessible
      accessibilityLabel={`${badge.name}, ${isEarned ? 'earned' : 'not earned yet'}. ${badge.how}`}>
      <View style={styles.patch}>
        <Svg width={54} height={54} viewBox="0 0 24 24" style={StyleSheet.absoluteFill}>
          <Path d={patch} fill={isEarned ? colors.line : colors.panelLine} />
          <Path d={patch} transform="translate(1 1) scale(.9167)" fill={isEarned ? fill : colors.surface} />
        </Svg>
        <View>
          <PixelEmoji emoji={badge.icon} size={32} color={isEarned ? ink : colors.textMuted} />
        </View>
      </View>
      <View style={styles.words}>
        <AppText>{badge.name}</AppText>
        <AppText variant="small">{badge.how}</AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  badges: { gap: space.md },
  badge: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  patch: { width: 54, height: 54, alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1 },
});
