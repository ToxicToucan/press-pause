/** What lies in a case: a disc or a cartridge. */

import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Holds } from '@/domain/shelves/box-kinds';

import { AppText } from '@/components/ui/app-text';

type Props = {
  holds: Holds;
  picture: ReactNode;
  /** How much of the disc is there. */
  disc?: number;
  /** Out of its box, so the tray around it isn't there. */
  isLoose?: boolean;
};

/** What lies in a case or a box, with the cover on it. It looks like that of no system. */
export function Inside({ holds, picture, disc = 1, isLoose }: Props) {
  // A disc fills the box by itself. Everything else gets the shape it really has.
  if (holds.what === 'disc')
    return (
      <Disc left={disc} isLoose={isLoose}>
        {picture}
      </Disc>
    );
  // As large as a disc beside it would make it, but never so small that nobody sees it.
  const large = Math.max(holds.width, holds.height);
  const share = Math.max(0.52, Math.min(0.9, large / 118));
  const size = {
    width: `${(share * 100 * holds.width) / large}%`,
    height: `${(share * 100 * holds.height) / large}%`,
  } as const;
  const shade = shades[holds.shade ?? 'plain'];
  return (
    <View style={styles.tray}>
      <View style={[size, styles.thing]}>
        {holds.what === 'floppy' ? (
          <View style={[styles.body, shades.dark]}>
            <View style={styles.shutter} />
            <View style={styles.label}>{picture}</View>
          </View>
        ) : holds.what === 'shell' ? (
          <View style={[styles.body, shades.pale]}>
            <Disc left={1}>{picture}</Disc>
          </View>
        ) : (
          <View style={[styles.body, shade]}>
            <View style={styles.label}>{picture}</View>
            <View style={styles.grip}>
              {Array.from({ length: holds.what === 'card' ? 5 : 9 }, (_, at) => (
                <View key={at} style={styles.groove} />
              ))}
            </View>
          </View>
        )}
      </View>
    </View>
  );
}

/** A disc: its print, a clear ring in the middle and the hub that holds it. Quarters of it can be missing. */
export function Disc({ left, isLoose, children }: { left: number; isLoose?: boolean; children: ReactNode }) {
  const gone = Math.round((1 - left) * 4);
  return (
    <View style={[styles.round, styles.well, isLoose && styles.loose]}>
      {left > 0 && <View style={[styles.round, styles.disc]}>{children}</View>}
      {left > 0 && quarters.slice(0, gone).map((at, index) => <View key={index} style={[styles.gone, at]} />)}
      <View style={[styles.round, styles.ring]}>
        <View style={[styles.round, styles.hub]} />
      </View>
      {left === 0 && (
        <View style={styles.slip}>
          <AppText
            variant="small"
            maxFontSizeMultiplier={1}
            numberOfLines={1}
            adjustsFontSizeToFit
            style={{ color: dark }}>
            Disc not included
          </AppText>
        </View>
      )}
    </View>
  );
}

/** A cartridge of any size, as it goes into a console. Small ones have no room for more than a label. */
export function Cartridge({
  width,
  height,
  color,
  children,
}: {
  width: number;
  height: number;
  color?: string;
  children: ReactNode;
}) {
  const edge = Math.max(1, Math.round(width / 24));
  const around = Math.max(2, Math.round(width / 11));
  return (
    <View
      style={{
        width,
        height,
        borderWidth: edge,
        borderColor: '#8a8693',
        backgroundColor: color ?? '#5d5a66',
      }}>
      <View
        style={{
          position: 'absolute',
          overflow: 'hidden',
          left: around - edge,
          right: around - edge,
          top: around - edge,
          bottom: Math.round(height * 0.24),
        }}>
        {children}
      </View>
      <View style={[styles.contacts, { left: around, right: around, height: Math.round(height * 0.13) }]} />
    </View>
  );
}

const dark = '#0c0b0e';
const quarters = [
  { right: 0, top: 0 },
  { right: 0, bottom: 0 },
  { left: 0, bottom: 0 },
] as const;
const shades = {
  plain: { backgroundColor: '#5d5a66', borderColor: '#77737f' },
  pale: { backgroundColor: '#a5a29c', borderColor: '#c4c1ba' },
  dark: { backgroundColor: '#2c2a32', borderColor: '#494650' },
};
const styles = StyleSheet.create({
  round: { borderRadius: 999 },
  well: { flex: 1, padding: '3%', backgroundColor: dark, overflow: 'hidden' },
  loose: { backgroundColor: 'transparent' },
  disc: { flex: 1, overflow: 'hidden', borderWidth: 4, borderColor: '#cfccd8', justifyContent: 'center' },
  gone: { position: 'absolute', width: '50%', height: '50%', backgroundColor: dark },
  ring: {
    position: 'absolute',
    left: '36%',
    right: '36%',
    top: '36%',
    bottom: '36%',
    padding: '6%',
    backgroundColor: '#cfccd8',
    borderWidth: 2,
    borderColor: '#8a8794',
  },
  hub: { flex: 1, backgroundColor: dark, borderWidth: 3, borderColor: '#4b4954' },
  slip: {
    position: 'absolute',
    left: '12%',
    right: '12%',
    top: '62%',
    padding: 4,
    alignItems: 'center',
    backgroundColor: '#f3eee1',
    transform: [{ rotate: '-5deg' }],
  },
  tray: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  thing: { backgroundColor: dark, padding: 3 },
  body: { flex: 1, padding: '6%', gap: 6, borderWidth: 3 },
  label: { flex: 1, overflow: 'hidden', justifyContent: 'center', borderWidth: 3, borderColor: dark },
  grip: { height: '12%', flexDirection: 'row', justifyContent: 'space-between' },
  groove: { width: '6%', backgroundColor: 'rgba(0, 0, 0, 0.35)' },
  contacts: { position: 'absolute', bottom: 0, backgroundColor: '#3f3d47' },
  shutter: { alignSelf: 'center', width: '46%', height: '24%', backgroundColor: '#a5a29c' },
});
