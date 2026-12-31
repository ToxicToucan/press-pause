/** The open case of a game, drawn flat. */

import { useMemo, type ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';

import { ratingOf } from '@/domain/shelves/console-names';
import type { Game } from '@/domain/games/game';
import { stateOf } from '@/domain/games/kinds';
import { caseBuildOf, dustAfter } from '@/domain/shelves/opening-case';
import { boxKinds, type BoxKind } from '@/domain/shelves/box-kinds';
import { borderWidth, space, useTheme } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { InPageColors } from '@/components/game/page-colors';
import type { BoxLooks } from './box';
import { ConsoleLogo } from './console-logo';
import { frontOf } from './front-layouts';
import { Inside } from './disc-and-cartridge';
import { OpeningCase, useDaysSince } from './opening-case';

type Props = Omit<
  ComponentProps<typeof OpeningCase>,
  'dust' | 'thing' | 'booklet' | 'background' | 'build' | 'tint'
> & {
  game: Game;
  looks: BoxLooks;
};

/** The case of a game: a disc or a cartridge in one half, and a booklet with its cover in the other. */
export function GameCase({ game, ...props }: Props) {
  return (
    <InPageColors gameId={game.id} setsClock={false}>
      <Case game={game} {...props} />
    </InPageColors>
  );
}

/** In the colors that the page of the game has, because the booklet becomes that page. */
function Case({ game, looks, ...props }: Props) {
  const { colors } = useTheme();
  const days = useDaysSince(game.lastPlayedAt);
  const kind: BoxKind = boxKinds[looks.kind];
  const build = useMemo(() => caseBuildOf(kind.size), [kind]);
  const { joke } = looks;
  return (
    <OpeningCase
      {...props}
      background={colors.background}
      dust={dustAfter(days)}
      build={build}
      tint={kind.made === 'card' ? cardboard : (frontOf(joke)?.shell ?? looks.colors[1])}
      thing={<Inside holds={kind.holds} picture={looks.picture} disc={joke?.disc} />}
      booklet={
        <View style={styles.booklet}>
          <View style={[styles.art, { borderColor: colors.line }]}>{looks.picture}</View>
          <AppText
            variant="screenTitle"
            maxFontSizeMultiplier={1}
            numberOfLines={2}
            style={{ color: colors.onBackground }}>
            {game.title}
          </AppText>
          <AppText maxFontSizeMultiplier={1} numberOfLines={1} style={{ color: colors.onBackgroundMuted }}>
            {[stateOf(game), ...looks.facts].filter(Boolean).join(' - ')}
          </AppText>
          {joke && (
            <>
              <View style={styles.maker}>
                <ConsoleLogo joke={joke} colors={looks.colors} height={44} />
                <View style={styles.rated}>
                  <AppText variant="label" maxFontSizeMultiplier={1} style={styles.black}>
                    {ratingOf(joke)[0]}
                  </AppText>
                  <AppText variant="small" maxFontSizeMultiplier={1} style={styles.black}>
                    {ratingOf(joke)[1]}
                  </AppText>
                </View>
              </View>
              <AppText
                variant="small"
                maxFontSizeMultiplier={1}
                numberOfLines={2}
                style={{ color: colors.onBackgroundMuted }}>
                {joke.slogan}
              </AppText>
            </>
          )}
        </View>
      }
    />
  );
}

/** Where a box is made of it. */
const cardboard = '#a98256';
const styles = StyleSheet.create({
  booklet: { flex: 1, padding: space.lg, gap: space.sm },
  maker: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  rated: {
    alignItems: 'center',
    paddingHorizontal: 6,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#111111',
  },
  black: { color: '#111111' },
  art: { height: '24%', borderWidth, overflow: 'hidden', justifyContent: 'center' },
});
