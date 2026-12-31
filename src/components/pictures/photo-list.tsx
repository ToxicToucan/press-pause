/** Photos in a row, to tap. */

import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { phoneName } from '@/config/phone';
import { photosAbout, type GamePhoto, type PhotoOwner } from '@/domain/pictures/photo';
import { photoCode, type Photo } from '@/domain/pictures/picture';
import { HoldToOpen } from '@/components/touch/motion';
import { useJournal } from '@/state/journal-context';
import { useGame, usePeople, usePhotos } from '@/state/records';
import { alsoInAlbum } from '@/state/pictures/photo-album';
import { usePhoto } from '@/state/pictures/photos';
import { borderWidth, space, useStyles, type Theme } from '@/theme';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { CheckBox } from '@/components/ui/check-row';
import { Problem, useSave } from '@/components/page/form-screen';
import { Panel } from '@/components/page/panel';
import { useUndo } from '@/components/ui/undo';
import { useShowMore } from '@/components/ui/use-show-more';

import { CroppedPhoto } from './cropped-photo';
import { ways } from './new-photos';

/** A square cut from a picture. Empty when the picture is gone. */
export function Thumbnail({ code, size }: { code: string; size: number }) {
  const styles = useStyles(makeStyles);
  const photo = usePhoto(code, 'small');
  return (
    <View accessible={false} style={[styles.square, { width: size, height: size }]}>
      {photo && <CroppedPhoto photo={photo} />}
      {photo === null && (
        <AppText variant="small" numberOfLines={2} style={styles.gone}>
          No picture
        </AppText>
      )}
    </View>
  );
}

const shownAtFirst = 6;

type PhotoListProps = { gameId: string; owner: PhotoOwner; label?: string };

/** The photos about one thing, and the buttons that add to them. */
export function PhotoList({ gameId, owner, label = 'Photos' }: PhotoListProps) {
  const styles = useStyles(makeStyles);
  const whole = useJournal();
  const { photos: journal } = whole;
  const every = usePhotos(gameId);
  const offerUndo = useUndo();
  const { saving, problem, run } = useSave();
  /** The ids that are ticked. Null when the player isn't picking any. */
  const [ticked, setTicked] = useState<string[] | null>(null);
  const game = useGame(gameId);
  const people = usePeople(gameId);
  const cut = useShowMore(shownAtFirst);
  if (!every) return null;
  const photos = photosAbout(every, owner);
  const { shown, moreLabel, showMore } = cut(photos);

  const add = (get: () => Promise<Photo | null>) =>
    run(async () => {
      const photo = await get();
      if (!photo) return;
      const id = await journal.add(gameId, owner, photo);
      offerUndo(await alsoInAlbum(whole, [photo], 'Added the photo'), () => journal.remove(id));
    });
  const picked = photos.filter(({ id }) => ticked?.includes(id));
  // The first tick turns selecting on, and "Done" turns it off again.
  const toggle = ({ id }: GamePhoto) =>
    setTicked((now) => (now?.includes(id) ? now.filter((other) => other !== id) : [...(now ?? []), id]));
  const remove = () =>
    run(async () => {
      const ids = picked.map(({ id }) => id);
      const codes = [
        game?.cover,
        game?.banner,
        game?.spine,
        ...(people ?? []).map(({ portrait }) => portrait),
      ];
      // A cover made from a photo keeps its picture when the photo is deleted. The message says so.
      const stays = picked.some(
        ({ pictureId }) => pictureId && codes.some((code) => code?.includes(pictureId)),
      );
      await journal.removeAll(ids);
      setTicked(null);
      offerUndo(
        `${ids.length === 1 ? 'Deleted 1 photo' : `Deleted ${ids.length} photos`}${
          stays ? '. The cover, banner, spine or portrait made from it stays' : ''
        }`,
        () => journal.restoreAll(ids),
      );
    });
  const open = ({ id }: GamePhoto) =>
    router.push({ pathname: '/game/[id]/photo', params: { id: gameId, photo: id } });

  return (
    <Panel
      label={label}
      note={photos.length > 0 ? String(photos.length) : undefined}
      menu={[
        ...ways.map(([label, , get]) => ({ label, inside: true, onPress: () => void add(get) })),
        ...(photos.length > 0
          ? [{ label: 'Select photos', inside: true, onPress: () => setTicked([]) }]
          : []),
      ]}>
      {photos.length > 0 && (
        <View style={styles.row}>
          {shown.map((photo, index) => (
            <HoldToOpen key={photo.id} onHold={() => toggle(photo)}>
              {(hold) => (
                <Pressable
                  accessibilityRole={ticked ? 'checkbox' : 'imagebutton'}
                  accessibilityState={ticked ? { checked: ticked.includes(photo.id) } : undefined}
                  aria-checked={ticked ? ticked.includes(photo.id) : undefined}
                  accessibilityLabel={
                    photo.description ?? `${photo.pictureId ? 'Photo' : 'Hidden photo'} ${index + 1}`
                  }
                  accessibilityHint={ticked ? undefined : 'Opens it. Hold it to pick several'}
                  onPress={() => (ticked ? toggle(photo) : open(photo))}
                  onLongPress={hold}
                  style={({ pressed }) => pressed && styles.pressed}>
                  {photo.pictureId ? (
                    <Thumbnail code={photoCode(photo.pictureId)} size={84} />
                  ) : (
                    <View style={[styles.square, styles.locked]}>
                      <AppText variant="small">Hidden</AppText>
                    </View>
                  )}
                  {ticked && (
                    <View style={styles.tick}>
                      <CheckBox checked={ticked.includes(photo.id)} />
                    </View>
                  )}
                </Pressable>
              )}
            </HoldToOpen>
          ))}
        </View>
      )}
      {moreLabel && <Button label={moreLabel} kind="quiet" onPress={showMore} />}
      {ticked && (
        <>
          <AppText variant="small">
            They go to Deleted, where you can bring them back. The photos on your {phoneName} are not touched.
          </AppText>
          <View style={styles.row}>
            <View style={styles.way}>
              <Button
                label={picked.length > 1 ? `Delete ${picked.length} photos` : 'Delete photo'}
                small
                disabled={saving || picked.length === 0}
                onPress={remove}
              />
            </View>
            <View style={styles.way}>
              <Button label="Cancel" kind="quiet" small onPress={() => setTicked(null)} />
            </View>
          </View>
        </>
      )}
      <View style={[styles.row, ticked && styles.away]}>
        {ways.map(([label, name, get]) => (
          <View key={label} style={styles.way}>
            <Button
              label={label}
              kind="quiet"
              small
              accessibilityLabel={name}
              disabled={saving}
              onPress={() => add(get)}
            />
          </View>
        ))}
        {photos.length > 0 && (
          <View style={styles.way}>
            <Button
              label="Select"
              kind="quiet"
              small
              accessibilityLabel="Select photos to delete"
              onPress={() => setTicked([])}
            />
          </View>
        )}
      </View>
      {saving && (
        <AppText variant="small" accessibilityLiveRegion="polite">
          One moment.
        </AppText>
      )}
      <Problem text={problem} />
    </Panel>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    square: { borderWidth, borderColor: colors.line, backgroundColor: colors.box, overflow: 'hidden' },
    locked: { width: 84, height: 84, alignItems: 'center', justifyContent: 'center' },
    gone: { padding: space.xs },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
    way: { flexGrow: 1 },
    away: { display: 'none' },
    tick: { position: 'absolute', top: space.xs, left: space.xs },
    pressed: { opacity: 0.6 },
  });
