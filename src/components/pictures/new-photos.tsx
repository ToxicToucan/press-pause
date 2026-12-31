/** Photos for something that isn't saved yet. They are kept with its draft and saved together with it. */

import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { centered, type Photo } from '@/domain/pictures/picture';
import { alsoInAlbum } from '@/state/pictures/photo-album';
import { pastePhoto, pickPhoto } from '@/state/pictures/photos';
import { useDraft } from '@/state/drafts';
import { useJournal } from '@/state/journal-context';
import { borderWidth, space, useStyles, type Theme } from '@/theme';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Problem, useSave } from '@/components/page/form-screen';

import { CroppedPhoto } from './cropped-photo';

/** The ways to add a photo, wherever that can be done. */
export const ways = [
  ['Choose', 'Add from your photos', () => pickPhoto('library')],
  ['Camera', 'Take a photo', () => pickPhoto('camera')],
  ['Paste', 'Paste a picture', () => pastePhoto()],
] as const;

export type PhotosToAdd = {
  /** Undefined while what is left from last time loads. */
  photos: Photo[] | undefined;
  change: (photos: Photo[]) => void;
  clear: () => void;
  /** Takes them away for a form that closes, with a way to put them back. Null when there are none. */
  drop: () => Promise<(() => Promise<void>) | null>;
  /** Says it in the message when they went to the album in Photos too. */
  tell: (message: string) => Promise<string>;
};

/**
 * The photos of a form that is still open. They have a draft of their own, because writing them down
 * again at every letter that is typed would be slow.
 */
export function usePhotosToAdd(form: string): PhotosToAdd {
  const journal = useJournal();
  const draft = useDraft<Photo[]>(`photos/${form}`);
  const [changed, setChanged] = useState<Photo[]>();
  const photos = changed ?? (draft.saved === undefined ? undefined : (draft.saved ?? []));
  const change = (next: Photo[]) => {
    setChanged(next);
    void (next.length > 0 ? draft.keep(next) : draft.clear());
  };
  return {
    photos,
    change,
    clear: () => change([]),
    drop: draft.drop,
    tell: (message) =>
      photos && photos.length > 0 ? alsoInAlbum(journal, photos, message) : Promise.resolve(message),
  };
}

/**
 * A row of small buttons for what else can go with a note, with Photo as the first. The ways to add one
 * come out under it, because a menu would still be closing when the camera opens.
 */
export function AddRow({
  photos = [],
  change,
  children,
}: Pick<PhotosToAdd, 'photos' | 'change'> & {
  /** More buttons for the same row. */
  children?: ReactNode;
}) {
  const styles = useStyles(makeStyles);
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <View style={styles.row}>
        <Button
          label="+ Photo"
          kind="quiet"
          small
          accessibilityLabel="Add a photo"
          accessibilityState={{ expanded: isOpen }}
          onPress={() => setIsOpen(!isOpen)}
        />
        {children}
      </View>
      <NewPhotos
        photos={photos}
        hasWays={isOpen}
        change={(next) => {
          setIsOpen(false);
          change(next);
        }}
      />
    </>
  );
}

/** The photos so far, each with a way to take it off, and the buttons that add to them. */
export function NewPhotos({
  photos = [],
  change,
  hasWays = true,
}: Pick<PhotosToAdd, 'photos' | 'change'> & { hasWays?: boolean }) {
  const styles = useStyles(makeStyles);
  const { saving, problem, run } = useSave();
  // Photos of a note that isn't saved yet. They wait here and are kept when the note is.
  const add = (get: () => Promise<Photo | null>) =>
    run(async () => {
      const photo = await get();
      if (photo) change([...photos, photo]);
    });
  return (
    <>
      {photos.length > 0 && (
        <View style={styles.row}>
          {photos.map((photo, index) => (
            <View key={`${index}-${photo.data.length}`} style={styles.photo}>
              <View
                accessible
                accessibilityRole="image"
                accessibilityLabel={`Photo ${index + 1}`}
                style={styles.square}>
                <CroppedPhoto
                  photo={{
                    uri: `data:image/jpeg;base64,${photo.data}`,
                    width: photo.width,
                    height: photo.height,
                    crop: centered,
                    fitting: null,
                  }}
                />
              </View>
              <Button
                label="×"
                kind="quiet"
                small
                accessibilityLabel={`Take off photo ${index + 1}`}
                onPress={() => change(photos.filter((other) => other !== photo))}
              />
            </View>
          ))}
        </View>
      )}
      {hasWays && (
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
      )}
      {saving && (
        <AppText variant="small" accessibilityLiveRegion="polite">
          One moment.
        </AppText>
      )}
      <Problem text={problem} />
    </>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
    photo: { gap: space.xs },
    square: {
      width: 84,
      height: 84,
      borderWidth,
      borderColor: colors.line,
      backgroundColor: colors.box,
      overflow: 'hidden',
    },
    way: { flexGrow: 1 },
  });
