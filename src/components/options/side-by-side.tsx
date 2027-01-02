/** How much is in two journals, next to each other: a backup, and the one on this device. */

import { StyleSheet, View } from 'react-native';

import { thisDevice } from '@/config/desktop';
import type { BackupPreview, JournalCounts } from '@/storage/backup';
import { space } from '@/theme';
import { AppText } from '@/components/ui/app-text';

/** What is counted, in the words of the app. */
export const countLabels: Record<keyof JournalCounts, string> = {
  games: 'Games',
  entries: 'Notes and to-dos',
  sessions: 'Stopping points',
  people: 'Characters',
  places: 'Places',
  maps: 'Maps',
  photos: 'Photos',
};

type LineProps = { label: string; file: string | number; now: string | number; isHead?: boolean };

/** VoiceOver reads a line as a whole. Where the two differ, the numbers stand out. */
function Line({ label, file, now, isHead }: LineProps) {
  const isDifferent = !isHead && file !== now;
  const numbers = [file, now].map((value, at) => (
    <AppText
      key={at}
      variant={isHead ? 'small' : 'body'}
      tone={isDifferent || isHead ? undefined : 'textMuted'}
      style={styles.number}>
      {String(value)}
    </AppText>
  ));
  return (
    <View
      accessible
      accessibilityRole={isHead ? 'header' : undefined}
      accessibilityLabel={
        isHead ? undefined : `${label}: ${file} in the backup, ${now} on this ${thisDevice}`
      }
      style={styles.line}>
      <AppText variant={isHead ? 'small' : 'body'} style={styles.label}>
        {label}
      </AppText>
      {numbers}
    </View>
  );
}

/** Everything a backup has, counted beside what is on this device. What neither has is left out. */
export function SideBySide({ preview }: { preview: BackupPreview }) {
  const { now, pdfs } = preview;
  return (
    <View>
      <Line isHead label="" file="Backup" now={`This ${thisDevice}`} />
      {(Object.keys(countLabels) as (keyof JournalCounts)[])
        // Games always show, or an empty backup would have no lines at all.
        .filter((name) => name === 'games' || preview[name] + now[name] > 0)
        .map((name) => (
          <Line key={name} label={countLabels[name]} file={preview[name]} now={now[name]} />
        ))}
      {pdfs && pdfs.inFile + pdfs.now > 0 && <Line label="PDFs" file={pdfs.inFile} now={pdfs.now} />}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 28 },
  label: { flex: 1 },
  number: { width: '24%', textAlign: 'right', fontVariant: ['tabular-nums'] },
});
