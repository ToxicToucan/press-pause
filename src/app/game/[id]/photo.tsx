import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Image } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Field } from '@/components/field';
import { FormScreen, Problem, useSave } from '@/components/form-screen';
import { Panel } from '@/components/panel';
import { Screen } from '@/components/screen';
import { useUndo } from '@/components/undo';
import { backTo } from '@/components/world-links';
import type { GamePhoto } from '@/domain/photo';
import { photoCode } from '@/domain/picture';
import { useGame, useJournal, usePeople, usePhotos } from '@/state/journal-provider';
import { usePhoto } from '@/state/photos';

export default function PhotoScreen() {
  const { id, photo: photoId } = useLocalSearchParams<{ id: string; photo: string }>();
  const game = useGame(id);
  const photos = usePhotos(id);
  const photo = photos?.find((item) => item.id === photoId);
  const close = () => backTo(() => router.replace({ pathname: '/game/[id]', params: { id } }));
  if (!game || !photos) return <Screen />;
  return (
    <FormScreen title={game.title} onCancel={close}>
      {photo ? (
        <PhotoPage key={photo.id} photo={photo} onClose={close} />
      ) : (
        <AppText tone="textMuted">There is no photo here any more.</AppText>
      )}
    </FormScreen>
  );
}

/** The whole photo, what it shows, and what it can be used for. */
function PhotoPage({ photo, onClose }: { photo: GamePhoto; onClose: () => void }) {
  const { photos, people: journal, games } = useJournal();
  const { id, gameId, personId, pictureId } = photo;
  const code = photoCode(pictureId);
  const shown = usePhoto(code);
  const person = usePeople(gameId)?.find((item) => item.id === personId);
  const game = useGame(gameId);
  const offerUndo = useUndo();
  const [text, setText] = useState(photo.description ?? '');
  const { saving, problem, run } = useSave();
  return (
    <>
      <Panel main label="Photo">
        {shown && (
          <Image
            accessible
            accessibilityLabel={photo.description ?? 'Photo without a description'}
            source={{ uri: shown.uri }}
            resizeMode="contain"
            style={{ width: '100%', aspectRatio: shown.width / shown.height }}
          />
        )}
        {shown === null && <AppText tone="textMuted">The picture is missing.</AppText>}
        <Field
          label="What it shows"
          placeholder="The symbol over the mill door"
          autoCorrect
          autoCapitalize="sentences"
          lines={2}
          value={text}
          onChangeText={setText}
        />
        <Problem text={problem} />
        <Button
          label="Save"
          disabled={saving || text.trim() === (photo.description ?? '')}
          onPress={() =>
            run(async () => {
              await photos.describe(id, text);
              onClose();
            })
          }
        />
      </Panel>
      {person && shown && (
        <Button
          label={`Use as ${person.kind === 'group' ? 'the group’s' : 'their'} portrait`}
          kind="quiet"
          disabled={saving}
          onPress={() =>
            run(async () => {
              const before = person.portrait;
              await journal.setPortrait(person.id, code);
              offerUndo('Changed the portrait', () => journal.setPortrait(person.id, before));
              router.replace({
                pathname: '/game/[id]/crop',
                params: { id: gameId, use: 'portrait', person: person.id },
              });
            })
          }
        />
      )}
      {game && shown && (
        <Button
          label="Use as the game's cover"
          kind="quiet"
          disabled={saving}
          onPress={() =>
            run(async () => {
              const { cover, banner } = game;
              await games.setPictures(gameId, { cover: code });
              offerUndo('Changed the picture', () => games.setPictures(gameId, { cover, banner }));
              router.replace({ pathname: '/game/[id]/crop', params: { id: gameId, use: 'cover' } });
            })
          }
        />
      )}
      <Button
        label="Delete photo"
        kind="quiet"
        disabled={saving}
        onPress={() =>
          run(async () => {
            await photos.remove(id);
            offerUndo('Deleted the photo', () => photos.restore(id));
            onClose();
          })
        }
      />
    </>
  );
}
