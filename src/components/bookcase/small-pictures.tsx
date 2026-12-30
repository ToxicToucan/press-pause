/** Small pictures that say what something does: the console of a game, and the back of its box. */

import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Game } from '@/domain/games/game';
import type { ConsoleArt } from '@/domain/shelves/console-art';
import { monitor, monitorOf } from '@/domain/shelves/stand';

import { useLooks } from '@/components/library/game-bookshelf';
import { ConsolePicture, DotPicture } from './console-picture';

/** The console that plays a game, or a monitor for a system that has none. */
export const SmallConsole = ({ art, width }: { art: ConsoleArt | null; width: number }) =>
  art ? (
    <ConsolePicture art={art} width={width} />
  ) : (
    <DotPicture paths={monitorOf(false)} wide={monitor.wide} high={monitor.high} dot={width / 64} />
  );

/** How high the pictures over the words of Play and Flip it are. */
export const smallHeight = 44;

/** Makes both as high as each other, whatever the shape of the console. */
export const SmallPicture = ({ children }: { children: ReactNode }) => (
  <View style={styles.picture}>{children}</View>
);

/** How wide the lines of its story are. */
const lines = ['100%', '82%', '94%', '60%'] as const;

/** The back of its box in its own colors: the title, a picture, a few lines and the bar code. */
export function SmallBack({ game, height }: { game: Game; height: number }) {
  const {
    colors: [paper, bright, light, dark],
    picture,
  } = useLooks(game);
  const dot = height / 29;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
      style={{ width: dot * 21, height, borderWidth: dot, borderColor: dark, backgroundColor: paper }}>
      <View style={{ height: dot * 4, backgroundColor: dark, padding: dot }}>
        <View style={{ height: dot * 1.5, width: '70%', backgroundColor: light }} />
      </View>
      <View style={[styles.row, { padding: dot, gap: dot }]}>
        <View style={{ width: dot * 8, overflow: 'hidden', borderWidth: dot / 2, borderColor: bright }}>
          {picture}
        </View>
        <View style={[styles.fills, { gap: dot }]}>
          {lines.map((width) => (
            <View key={width} style={{ width, height: dot, backgroundColor: light, opacity: 0.8 }} />
          ))}
        </View>
      </View>
      <View style={[styles.code, { height: dot * 5, padding: dot, backgroundColor: dark }]}>
        <View style={[styles.row, { width: dot * 7, backgroundColor: '#ffffff', gap: dot }]}>
          {[0, 1, 2].map((at) => (
            <View
              key={at}
              style={{ width: dot, height: '100%', marginLeft: dot / 2, backgroundColor: '#000000' }}
            />
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  fills: { flex: 1 },
  picture: { height: smallHeight, justifyContent: 'flex-end' },
  code: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'flex-end' },
});
