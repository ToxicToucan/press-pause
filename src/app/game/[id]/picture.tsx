import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Cover } from '@/components/cover';
import { builtInCovers, defaultCover } from '@/components/cover-art';
import { FormScreen, Problem, useSave } from '@/components/form-screen';
import { Panel } from '@/components/panel';
import { Screen } from '@/components/screen';
import { useUndo } from '@/components/undo';
import { backTo } from '@/components/world-links';
import { photoIdOf, type Photo } from '@/domain/picture';
import { useGame, useJournal } from '@/state/journal-provider';
import { pastePhoto, pickPhoto, searchForPicture } from '@/state/photos';
import { space } from '@/theme';

export default function PictureScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { games } = useJournal();
  const game = useGame(id);
  const { saving, problem, run } = useSave();
  const offerUndo = useUndo();
  const close = () => backTo(() => router.replace({ pathname: '/game/[id]', params: { id } }));
  if (!game) return <Screen />;

  const { cover, banner } = game;
  const finish = () => {
    offerUndo('Changed the picture', () => games.setPictures(id, { cover, banner }));
    close();
  };
  const openCrop = (use: 'cover' | 'banner') =>
    router.replace({ pathname: '/game/[id]/crop', params: { id, use } });

  const photoButtons = (use: 'cover' | 'banner') => {
    const save = (get: () => Promise<Photo | null>) =>
      run(async () => {
        const photo = await get();
        if (!photo) return;
        await games.setPhoto(id, use, photo);
        offerUndo('Changed the picture', () => games.setPictures(id, { cover, banner }));
        openCrop(use);
      });
    return (
      <>
        <View style={styles.pairs}>
          <View style={styles.pair}>
            <Button
              small
              label="Choose a photo"
              kind={use === 'cover' ? 'primary' : 'quiet'}
              accessibilityLabel={`Choose a photo for the ${use}`}
              disabled={saving}
              onPress={() => save(() => pickPhoto('library'))}
            />
          </View>
          <View style={styles.pair}>
            <Button
              small
              label="Take a photo"
              kind="quiet"
              accessibilityLabel={`Take a photo for the ${use}`}
              disabled={saving}
              onPress={() => save(() => pickPhoto('camera'))}
            />
          </View>
          <View style={styles.pair}>
            <Button
              small
              label="Search the web"
              kind="quiet"
              accessibilityLabel={`Search the web for a ${use}`}
              disabled={saving}
              onPress={() =>
                run(() => searchForPicture(`${game.title} ${use === 'cover' ? 'cover' : 'wallpaper'}`))
              }
            />
          </View>
          <View style={styles.pair}>
            <Button
              small
              label="Paste a picture"
              kind="quiet"
              accessibilityLabel={`Paste a picture for the ${use}`}
              disabled={saving}
              onPress={() => save(pastePhoto)}
            />
          </View>
        </View>
        {photoIdOf(use === 'banner' ? (banner ?? cover) : cover) && (
          <Button
            label="Move and zoom"
            kind="quiet"
            accessibilityLabel={`Move and zoom the ${use}`}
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
          Searching opens Google with the game&apos;s title. Hold a picture there, tap Copy, come back and
          paste it.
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
  pairs: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  pair: { flexGrow: 1, flexBasis: '45%' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  cover: { width: '31%', maxWidth: 110 },
  pressed: { opacity: 0.6 },
});
