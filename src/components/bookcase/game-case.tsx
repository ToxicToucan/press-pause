import type { ComponentProps, ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Game } from '@/domain/game';
import { stateOf } from '@/domain/kinds';
import { dustAfter } from '@/domain/opening-case';
import { hasCartridges } from '@/domain/platform';
import { borderWidth, space, useTheme } from '@/theme';

import { AppText } from '../app-text';
import { InPageColors } from '../page-colors';
import type { BoxLooks } from './box';
import { OpeningCase, useDaysSince } from './opening-case';

type Props = Omit<ComponentProps<typeof OpeningCase>, 'dust' | 'thing' | 'booklet' | 'background'> & {
  game: Game;
  looks: BoxLooks;
};

/** The case of a game: a disc or a cartridge in one half, and a booklet with its cover in the other. */
export function GameCase({ game, ...props }: Props) {
  return (
    <InPageColors gameId={game.id} setsClock={false}>
      <Inside game={game} {...props} />
    </InPageColors>
  );
}

/** In the colors that the page of the game has, because the booklet becomes that page. */
function Inside({ game, looks, ...props }: Props) {
  const { colors } = useTheme();
  const days = useDaysSince(game.lastPlayedAt);
  return (
    <OpeningCase
      {...props}
      background={colors.background}
      dust={dustAfter(days)}
      thing={hasCartridges(game.platform) ? <Cartridge label={looks.picture} /> : <Disc print={looks.picture} />}
      booklet={
        <View style={styles.booklet}>
          <View style={[styles.art, { borderColor: colors.line }]}>{looks.picture}</View>
          <AppText variant="screenTitle" maxFontSizeMultiplier={1} numberOfLines={2} style={{ color: colors.onBackground }}>
            {game.title}
          </AppText>
          <AppText maxFontSizeMultiplier={1} numberOfLines={1} style={{ color: colors.onBackgroundMuted }}>
            {[stateOf(game), ...looks.facts].filter(Boolean).join(' - ')}
          </AppText>
        </View>
      }
    />
  );
}

/** Any disc: its print, a clear ring in the middle and the hub that holds it. */
const Disc = ({ print }: { print: ReactNode }) => (
  <View style={[styles.round, styles.well]}>
    <View style={[styles.round, styles.disc]}>
      {print}
      <View style={[styles.round, styles.ring]}>
        <View style={[styles.round, styles.hub]} />
      </View>
    </View>
  </View>
);

/** Any cartridge: a label and the grip under it. It looks like that of no system. */
const Cartridge = ({ label }: { label: ReactNode }) => (
  <View style={styles.tray}>
    <View style={styles.cartridge}>
      <View style={styles.label}>{label}</View>
      <View style={styles.grip}>
        {Array.from({ length: 9 }, (_, at) => (
          <View key={at} style={styles.groove} />
        ))}
      </View>
    </View>
  </View>
);

const dark = '#0c0b0e';
const styles = StyleSheet.create({
  booklet: { flex: 1, padding: space.lg, gap: space.sm },
  art: { height: '34%', borderWidth, overflow: 'hidden', justifyContent: 'center' },
  round: { borderRadius: 999 },
  well: { flex: 1, padding: '3%', backgroundColor: dark },
  disc: { flex: 1, overflow: 'hidden', borderWidth: 4, borderColor: '#cfccd8', justifyContent: 'center' },
  ring: { position: 'absolute', left: '36%', right: '36%', top: '36%', bottom: '36%', padding: '6%', backgroundColor: '#cfccd8', borderWidth: 2, borderColor: '#8a8794' },
  hub: { flex: 1, backgroundColor: dark, borderWidth: 3, borderColor: '#4b4954' },
  tray: { position: 'absolute', left: 0, right: 0, top: '9%', bottom: '9%', padding: '4%', backgroundColor: dark },
  cartridge: { flex: 1, padding: '6%', gap: 8, backgroundColor: '#5d5a66', borderWidth: 3, borderColor: '#77737f' },
  label: { flex: 1, overflow: 'hidden', justifyContent: 'center', borderWidth: 3, borderColor: dark },
  grip: { height: '14%', flexDirection: 'row', justifyContent: 'space-between' },
  groove: { width: '6%', backgroundColor: '#3f3d47' },
});
