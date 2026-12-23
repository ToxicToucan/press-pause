import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { photosAbout, type GamePhoto, type PhotoOwner } from '@/domain/photo';
import { photoCode, type Photo } from '@/domain/picture';
import { useJournal, usePhotos } from '@/state/journal-provider';
import { pastePhoto, pickPhoto, usePhoto } from '@/state/photos';
import { borderWidth, space, useStyles, type Theme } from '@/theme';

import { AppText } from './app-text';
import { Button } from './button';
import { CroppedPhoto } from './cropped-photo';
import { Problem, useSave } from './form-screen';
import { Panel } from './panel';
import { useUndo } from './undo';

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
const ways = [
  ['Photos', 'Add from your photos', () => pickPhoto('library')],
  ['Camera', 'Take a photo', () => pickPhoto('camera')],
  ['Paste', 'Paste a picture', pastePhoto],
] as const;

/** The photos about one thing, and the buttons that add to them. */
export function PhotoList({ gameId, owner }: { gameId: string; owner: PhotoOwner }) {
  const styles = useStyles(makeStyles);
  const { photos: journal } = useJournal();
  const every = usePhotos(gameId);
  const offerUndo = useUndo();
  const { saving, problem, run } = useSave();
  const [showAll, setShowAll] = useState(false);
  if (!every) return null;
  const photos = photosAbout(every, owner);
  const shown = showAll ? photos : photos.slice(0, shownAtFirst);

  const add = (get: () => Promise<Photo | null>) =>
    run(async () => {
      const photo = await get();
      if (!photo) return;
      const id = await journal.add(gameId, owner, photo);
      offerUndo('Added the photo', () => journal.remove(id));
    });
  const open = ({ id }: GamePhoto) =>
    router.push({ pathname: '/game/[id]/photo', params: { id: gameId, photo: id } });

  return (
    <Panel label="Photos" note={photos.length > 0 ? String(photos.length) : undefined}>
      {photos.length > 0 && (
        <View style={styles.row}>
          {shown.map((photo, index) => (
            <Pressable
              key={photo.id}
              accessibilityRole="imagebutton"
              accessibilityLabel={
                photo.description ?? `${photo.pictureId ? 'Photo' : 'Hidden photo'} ${index + 1}`
              }
              accessibilityHint="Opens it"
              onPress={() => open(photo)}
              style={({ pressed }) => pressed && styles.pressed}>
              {photo.pictureId ? (
                <Thumbnail code={photoCode(photo.pictureId)} size={84} />
              ) : (
                <View style={[styles.square, styles.locked]}>
                  <AppText variant="small">Hidden</AppText>
                </View>
              )}
            </Pressable>
          ))}
        </View>
      )}
      {shown.length < photos.length && (
        <Button label={`Show all ${photos.length}`} kind="quiet" onPress={() => setShowAll(true)} />
      )}
      <View style={styles.row}>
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
    pressed: { opacity: 0.6 },
  });
