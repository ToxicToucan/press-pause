/** For Details on a PC: which program the game is, so Play can start it. */

import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { usePcGame } from '@/state/pc-games';

import { useHold } from '@/components/page/box-context';
import { AppText } from '@/components/ui/app-text';

/** Which program on the PC belongs to this game. It only shows there. */
export function ProgramRow({ gameId, title }: { gameId: string; title: string }) {
  const hold = useHold();
  const onPc = usePcGame(gameId);
  const [failed, setFailed] = useState(false);
  if (!onPc) return null;
  const { file, pick } = onPc;
  return (
    <Pressable
      onLongPress={hold}
      accessibilityRole="button"
      accessibilityLabel={file ? `On this PC: ${file}. Pick another program` : 'Pick its program on this PC'}
      onPress={() => {
        setFailed(false);
        pick(title).catch(() => setFailed(true));
      }}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <AppText variant="small">On this PC</AppText>
      <AppText tone="link">{file || 'Pick its program'}</AppText>
      {failed && (
        <AppText variant="small" tone="danger" accessibilityLiveRegion="polite">
          That didn&apos;t work. Try again.
        </AppText>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 44 },
  pressed: { opacity: 0.6 },
});
