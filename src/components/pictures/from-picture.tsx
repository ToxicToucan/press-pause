/** The button From a picture. */

import { router } from 'expo-router';
import type { PropsWithChildren } from 'react';
import { StyleSheet, View } from 'react-native';

import type { ScreenKind } from '@/domain/pictures/screen-text';
import { canReadScreens } from '@/state/pictures/read-screen';
import { space } from '@/theme';

import { Button } from '@/components/ui/button';

/** Puts "From a picture" beside the button that adds one by hand, where the phone can read pictures. */
export function FromPicture(props: PropsWithChildren<{ gameId: string; kind: ScreenKind | null }>) {
  const { gameId: id, kind, children } = props;
  if (!canReadScreens || !kind) return children;
  return (
    <View style={styles.row}>
      <View style={styles.button}>{children}</View>
      <View style={styles.button}>
        <Button
          label="From a picture"
          kind="quiet"
          accessibilityHint="Reads the names in a picture of the game's screen"
          onPress={() => router.push({ pathname: '/game/[id]/from-picture', params: { id, kind } })}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // A long name on the first one puts them under each other.
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  button: { flexGrow: 1 },
});
