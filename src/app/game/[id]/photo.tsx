/** One photo. */

import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable } from 'react-native';

import { leaveToGame } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/writing/field';
import { FormScreen, Problem, useSave } from '@/components/page/form-screen';
import { HiddenGate, HideButton } from '@/components/journal/spoilers';
import { GoneNotice } from '@/components/ui/missing-game';
import { Panel } from '@/components/page/panel';
import { ZoomPhoto } from '@/components/pictures/zoom-photo';
import { Screen } from '@/components/page/screen';
import { useUndo } from '@/components/ui/undo';
import { picturesOf } from '@/domain/games/game';
import type { GamePhoto } from '@/domain/pictures/photo';
import { photoCode } from '@/domain/pictures/picture';
import { useJournal } from '@/state/journal-context';
import { useGame, usePeople, usePhotos, useRevealed } from '@/state/records';
import { usePhoto } from '@/state/pictures/photos';

/** The page of one photo. */
export default function PhotoScreen() {
  const { id, photo: photoId } = useLocalSearchParams<{ id: string; photo: string }>();
  const game = useGame(id);
  const photos = usePhotos(id);
  const saved = photos?.find((item) => item.id === photoId);
  const revealed = useRevealed('photo', saved);
  const { record: photo } = revealed;
  const close = () => leaveToGame(id);
  if (!game || !photos || (saved && photo === undefined)) return <Screen />;
  if (saved && saved.hidden.length > 0 && !revealed.isOpen) {
    return <HiddenGate title={game.title} kind="photo" record={saved} revealed={revealed} onCancel={close} />;
  }
  return (
    <FormScreen title={game.title} onCancel={close}>
      {photo ? (
        <PhotoPage key={photo.id} photo={photo} onClose={close} />
      ) : (
        <GoneNotice text="There is no photo here any more." />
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
  const [isZoomed, setIsZoomed] = useState(false);
  const { saving, problem, run } = useSave();
  return (
    <>
      <Panel main label="Photo">
        {shown && (
          <>
            <Pressable
              accessibilityRole="imagebutton"
              accessibilityLabel={photo.description ?? 'Photo without a description'}
              accessibilityHint="Shows it on the whole screen, to zoom in"
              onPress={() => setIsZoomed(true)}>
              <Image
                accessible={false}
                source={{ uri: shown.uri }}
                resizeMode="contain"
                style={{ width: '100%', aspectRatio: shown.width / shown.height }}
              />
            </Pressable>
            <Button label="Zoom in" kind="quiet" small onPress={() => setIsZoomed(true)} />
            {isZoomed && (
              <ZoomPhoto photo={shown} words={photo.description} onClose={() => setIsZoomed(false)} />
            )}
          </>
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
          disabled={saving}
          why={text.trim() === (photo.description ?? '') && 'Nothing changed yet.'}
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
              const before = await journal.setPortrait(person.id, code);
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
              const before = picturesOf(game);
              await games.setPictures(gameId, { cover: code });
              offerUndo('Changed the picture', () => games.setPictures(gameId, before));
              router.replace({ pathname: '/game/[id]/crop', params: { id: gameId, use: 'cover' } });
            })
          }
        />
      )}
      {shown && (
        <Button
          label="Use as a map"
          kind="quiet"
          disabled={saving}
          onPress={() =>
            router.replace({ pathname: '/game/[id]/map-form', params: { id: gameId, picture: pictureId } })
          }
        />
      )}
      <HideButton kind="photo" record={photo} />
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
