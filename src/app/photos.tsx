/** All pictures, and how much room they take. */

import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { BackLink } from '@/components/tabs/back-link';
import { Button } from '@/components/ui/button';
import { CheckBox } from '@/components/ui/check-row';
import { Problem, useSave } from '@/components/page/form-screen';
import { LinkRow } from '@/components/ui/link-row';
import { Panel } from '@/components/page/panel';
import { Thumbnail } from '@/components/pictures/photo-list';
import { Row } from '@/components/ui/row';
import { Screen } from '@/components/page/screen';
import { useUndo } from '@/components/ui/undo';
import { useShowMore } from '@/components/ui/use-show-more';
import { openMap, openPerson, openRuns } from '@/components/journal/game-routes';
import { describeSize, type StoredPicture } from '@/domain/pictures/photo';
import { photoCode } from '@/domain/pictures/picture';
import { buzz } from '@/state/haptics';
import { useJournal } from '@/state/journal-context';
import { useStoredPictures } from '@/state/records';
import { space } from '@/theme';

const shownAtFirst = 30;

/** Opens the page a picture belongs to, which depends on what it is used for. */
function open({ gameId, use, photoId, personId, mapId, inOtherRun }: StoredPicture) {
  // Its page only opens in its own playthrough.
  if (inOtherRun) openRuns(gameId);
  else if (use === 'photo' && photoId) {
    router.push({ pathname: '/game/[id]/photo', params: { id: gameId, photo: photoId } });
  } else if (use === 'portrait' && personId) openPerson(gameId, personId);
  else if (mapId) openMap(gameId, mapId);
  else router.push({ pathname: '/game/[id]/picture', params: { id: gameId } });
}

/** Every picture in the journal, largest first, and which of them to clear out. */
export default function PhotosScreen() {
  const { photos: journal } = useJournal();
  const stored = useStoredPictures();
  const offerUndo = useUndo();
  const { saving, problem, run } = useSave();
  const [picked, setPicked] = useState<string[]>([]);
  const cut = useShowMore(shownAtFirst);
  if (!stored) return <Screen />;

  // Deleted pictures still take up room until they are deleted for good.
  const { pictures, deletedBytes } = stored;
  const total = pictures.reduce((sum, { bytes }) => sum + bytes, deletedBytes);
  const { shown, moreLabel, showMore } = cut(pictures);
  // Without one that can be ticked, no room is kept for the boxes.
  const hasBoxes = pictures.some(({ photoId }) => photoId);
  // Something can be deleted elsewhere while it is ticked here.
  const chosen = pictures.filter(({ photoId }) => photoId && picked.includes(photoId));
  const toggle = (id: string) =>
    setPicked(picked.includes(id) ? picked.filter((other) => other !== id) : [...picked, id]);

  const remove = () =>
    run(async () => {
      const ids = chosen.map(({ photoId }) => photoId!);
      await journal.removeAll(ids);
      setPicked([]);
      offerUndo(ids.length === 1 ? 'Deleted 1 photo' : `Deleted ${ids.length} photos`, () =>
        journal.restoreAll(ids),
      );
    });

  return (
    <Screen>
      <BackLink onPress={() => leavePage('/more')} />
      <AppText variant="screenTitle">Photos</AppText>
      <Panel main label="Space used">
        <Row label="All pictures" value={total > 0 ? describeSize(total) : 'None'} />
        {deletedBytes > 0 && (
          <>
            <LinkRow
              label="In Deleted"
              value={describeSize(deletedBytes)}
              onPress={() => router.push('/deleted')}
            />
            <AppText variant="small">Delete those forever to get the room back.</AppText>
          </>
        )}
      </Panel>
      <Panel
        list={shown.length}
        label="Largest first"
        note={pictures.length > 0 ? String(pictures.length) : undefined}>
        {pictures.length === 0 && <AppText tone="textMuted">No photos yet.</AppText>}
        <Problem text={problem} />
        {shown.map((picture) => {
          const { id, photoId, isHidden, title, about, bytes } = picture;
          const checked = Boolean(photoId && picked.includes(photoId));
          return (
            <View key={id} style={styles.row}>
              {photoId ? (
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityLabel={`Pick ${title}, ${about}`}
                  accessibilityState={{ checked }}
                  aria-checked={checked}
                  onPress={() => {
                    buzz('tick');
                    toggle(photoId);
                  }}
                  style={styles.check}>
                  <CheckBox checked={checked} />
                </Pressable>
              ) : (
                hasBoxes && <View style={styles.check} />
              )}
              <View style={styles.words}>
                <LinkRow
                  label={title}
                  about={about}
                  value={describeSize(bytes)}
                  picture={isHidden ? undefined : <Thumbnail code={photoCode(id)} size={48} />}
                  onPress={() => open(picture)}
                />
              </View>
            </View>
          );
        })}
        {moreLabel && <Button label={moreLabel} kind="quiet" onPress={showMore} />}
        {chosen.length > 0 && (
          <Button
            label={chosen.length === 1 ? 'Delete 1 photo' : `Delete ${chosen.length} photos`}
            disabled={saving}
            onPress={remove}
          />
        )}
      </Panel>
      {pictures.length > 0 && (
        <AppText variant="small">
          {hasBoxes
            ? "A cover, banner, spine, portrait or map can't be ticked. Open it to change it."
            : 'Covers, banners, spines, portraits and maps are changed on their own page. Tap one to open it.'}
        </AppText>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  check: { width: 44, minHeight: 56, justifyContent: 'center' },
  words: { flex: 1, paddingVertical: space.xs },
});
