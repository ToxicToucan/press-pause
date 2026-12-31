/** Picks a cover or a banner. */

import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { leaveToGame } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Cover } from '@/components/pictures/cover';
import { builtInCovers, defaultCover } from '@/components/pictures/cover-art';
import { ShelfPicture } from '@/components/library/game-bookshelf';
import { FormScreen, Problem, useSave } from '@/components/page/form-screen';
import { PageColorChoices } from '@/components/game/page-colors';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { useUndo } from '@/components/ui/undo';
import { picturesOf, type GamePictures } from '@/domain/games/game';
import { photoCode, photoIdOf, type Photo } from '@/domain/pictures/picture';
import { useJournal } from '@/state/journal-context';
import { useShelfStyle } from '@/state/preferences';
import { useGame } from '@/state/records';
import { alsoInAlbum } from '@/state/pictures/photo-album';
import { pastePhoto, pickPhoto, searchForPicture } from '@/state/pictures/photos';
import { space } from '@/theme';

const searchWords = { cover: 'cover', banner: 'wallpaper', spine: 'game spine' };

/** Picks the pictures of a game: its cover, its banner, the side of its box, and the colors of its page. */
export default function PictureScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const journal = useJournal();
  const { games } = journal;
  const game = useGame(id);
  const { saving, problem, run } = useSave();
  const offerUndo = useUndo();
  const close = () => leaveToGame(id);
  const shelves = useShelfStyle();
  if (!game) return <Screen />;

  const { cover, banner, spine } = game;
  // The pictures of now, for Undo.
  const before = picturesOf(game);
  const coverPhoto = photoIdOf(cover);
  const finish = () => {
    offerUndo('Changed the picture', () => games.setPictures(id, before));
    close();
  };
  const openCrop = (use: keyof GamePictures) =>
    router.replace({ pathname: '/game/[id]/crop', params: { id, use } });

  // Simple shelves have no boxes to show it on.
  const hasSpines = shelves && (shelves.look !== 'simple' || spine !== null);

  // The same row of buttons for the cover, the banner and the side of the box.
  const photoButtons = (use: keyof GamePictures) => {
    const save = (get: () => Promise<Photo | null>) =>
      run(async () => {
        const photo = await get();
        if (!photo) return;
        await games.setPhoto(id, use, photo);
        const message = await alsoInAlbum(journal, [photo], 'Changed the picture');
        offerUndo(message, () => games.setPictures(id, before));
        openCrop(use);
      });
    return (
      <>
        <View style={styles.pairs}>
          <View style={styles.pair}>
            <Button
              small
              label="Choose"
              kind={use === 'cover' ? 'primary' : 'quiet'}
              accessibilityLabel={`Choose a photo for the ${use}`}
              disabled={saving}
              onPress={() => save(() => pickPhoto('library'))}
            />
          </View>
          <View style={styles.pair}>
            <Button
              small
              label="Camera"
              kind="quiet"
              accessibilityLabel={`Camera for the ${use}`}
              disabled={saving}
              onPress={() => save(() => pickPhoto('camera'))}
            />
          </View>
          <View style={styles.pair}>
            <Button
              small
              label="Search web"
              kind="quiet"
              accessibilityLabel={`Search web for a ${use}`}
              disabled={saving}
              onPress={() => run(() => searchForPicture(`${game.title} ${searchWords[use]}`))}
            />
          </View>
          <View style={styles.pair}>
            <Button
              small
              label="Paste"
              kind="quiet"
              accessibilityLabel={`Paste for the ${use}`}
              disabled={saving}
              onPress={() => save(pastePhoto)}
            />
          </View>
        </View>
        {photoIdOf(use === 'banner' ? (banner ?? cover) : game[use]) && (
          <Button
            label={use === 'cover' ? 'Fit, move or zoom' : 'Move and zoom'}
            kind="quiet"
            accessibilityLabel={use === 'cover' ? 'Fit, move or zoom the cover' : `Move and zoom the ${use}`}
            disabled={saving}
            onPress={() => openCrop(use)}
          />
        )}
      </>
    );
  };

  return (
    <FormScreen title={game.title} onCancel={close}>
      <Problem text={problem} />
      {saving && (
        <AppText variant="small" accessibilityLiveRegion="polite">
          One moment.
        </AppText>
      )}
      <Panel main label="Cover">
        {photoButtons('cover')}
        <AppText variant="small">
          &quot;Search web&quot; opens Google with the game&apos;s title. Hold a picture there, tap Copy, come
          back and tap Paste.
        </AppText>
      </Panel>
      <Panel label="Banner">
        <AppText variant="small">
          {banner ? 'It has its own picture.' : 'It shows the same picture as the cover.'}
        </AppText>
        {photoButtons('banner')}
        {photoIdOf(banner ?? cover) && (
          <Button
            label="Pixel art"
            kind="quiet"
            disabled={saving}
            onPress={() =>
              run(async () => {
                await games.setPictures(id, { banner: defaultCover(game) });
                finish();
              })
            }
          />
        )}
        {banner && (
          <Button
            label="Same as the cover"
            kind="quiet"
            disabled={saving}
            onPress={() =>
              run(async () => {
                await games.setPictures(id, { banner: null });
                finish();
              })
            }
          />
        )}
      </Panel>
      {hasSpines && (
        <Panel label="Spine">
          <View style={styles.spine}>
            <View style={styles.shown}>
              <ShelfPicture game={game} pose="spine" width={84} />
            </View>
            <AppText variant="small" style={styles.words}>
              {spine
                ? 'The side with your own picture.'
                : 'The side of the box on your shelves. It shows the title.'}
            </AppText>
          </View>
          {photoButtons('spine')}
          {coverPhoto && coverPhoto !== photoIdOf(spine) && (
            <Button
              label="Cut it from the cover"
              kind="quiet"
              disabled={saving}
              onPress={() =>
                run(async () => {
                  await games.setPictures(id, { spine: photoCode(coverPhoto) });
                  offerUndo('Changed the spine', () => games.setPictures(id, before));
                  openCrop('spine');
                })
              }
            />
          )}
          {spine && (
            <Button
              label="Show the title"
              kind="quiet"
              disabled={saving}
              onPress={() =>
                run(async () => {
                  await games.setPictures(id, { spine: null });
                  finish();
                })
              }
            />
          )}
        </Panel>
      )}
      <Panel label="Page colors">
        <PageColorChoices game={game} />
      </Panel>
      <Panel label="Built-in pictures">
        <View style={styles.grid}>
          {builtInCovers(game.genre).map((picture, index) => (
            <Pressable
              key={picture}
              accessibilityRole="button"
              accessibilityLabel={`Picture ${index + 1}, ${picture.split('.')[0]}`}
              disabled={saving}
              onPress={() =>
                run(async () => {
                  await games.setPictures(id, { cover: picture });
                  finish();
                })
              }
              style={({ pressed }) => [styles.cover, pressed && styles.pressed]}>
              <Cover game={{ ...game, cover: picture }} />
            </Pressable>
          ))}
        </View>
      </Panel>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  spine: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  shown: { padding: space.xs },
  words: { flex: 1 },
  pairs: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  pair: { flexGrow: 1, flexBasis: '45%' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  cover: { width: '31%', maxWidth: 110 },
  pressed: { opacity: 0.6 },
});
