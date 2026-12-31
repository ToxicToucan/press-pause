/** Send to a friend. */

import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { leaveToGame } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { BackLink } from '@/components/tabs/back-link';
import { Button } from '@/components/ui/button';
import { Chip, Chips } from '@/components/ui/chip';
import { Field } from '@/components/writing/field';
import { Problem, useSave } from '@/components/page/form-screen';
import { FriendCard, layOut } from '@/components/pictures/friend-picture';
import { Panel } from '@/components/page/panel';
import { pictureEdges } from '@/components/pictures/picture-window';
import { Screen } from '@/components/page/screen';
import { useDrawing } from '@/components/pictures/use-drawing';
import {
  describeFriendPicture,
  friendParts,
  friendPicture,
  longestWords,
  partsWithSomething,
  type FriendPart,
} from '@/domain/pictures/friend-picture';
import { fileName } from '@/domain/games/game';
import { useDraft } from '@/state/drafts';
import { useJournal } from '@/state/journal-context';
import { useFriendLeftOut } from '@/state/preferences';
import { useAchievements, useGame, useRuns } from '@/state/records';
import { usePhoto } from '@/state/pictures/photos';
import { useTheme } from '@/theme';

/** A picture of one game to send to a friend. The player sees all of it first and picks what is on it. */
export default function ShareScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { settings } = useJournal();
  const theme = useTheme();
  const game = useGame(id);
  const runs = useRuns(id);
  const achievements = useAchievements(id);
  const leftOut = useFriendLeftOut();
  const photo = usePhoto(game?.cover ?? null);
  const draft = useDraft<string>(`share/${id}`);
  const [typed, setTyped] = useState<string>();
  const { ref, onLayout, share } = useDrawing({
    width: pictureEdges.width,
    height: pictureEdges.width,
  });
  const { saving, problem, run } = useSave();
  const close = () => leaveToGame(id);
  if (game === null) {
    return (
      <Screen>
        <BackLink onPress={close} />
        <AppText>This game isn&apos;t in your library.</AppText>
      </Screen>
    );
  }
  // Without the photo the picture would show pixel art for a moment, and could be sent that way.
  const isReady = runs && achievements && leftOut && draft.saved !== undefined && photo !== undefined;
  if (!game || !isReady) return <Screen />;

  const words = typed ?? draft.saved ?? '';
  const about = { game, runs, achievements };
  // First what is on the picture, then where everything goes. Drawing it only follows that.
  const picture = friendPicture({ ...about, leftOut, words });
  const layout = layOut(picture, photo, theme);
  const toggle = (part: FriendPart) =>
    run(() => {
      const next = leftOut.includes(part) ? leftOut.filter((other) => other !== part) : [...leftOut, part];
      return settings.set('friendLeavesOut', next.join(','));
    });

  return (
    <Screen>
      <BackLink onPress={close} />
      <AppText variant="screenTitle">Send to a friend</AppText>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={describeFriendPicture(picture)}
        onLayout={onLayout}
        style={[styles.picture, { aspectRatio: pictureEdges.width / layout.height }]}>
        <FriendCard ref={ref} picture={picture} game={game} photo={photo} layout={layout} />
      </View>
      <Problem text={problem} />
      <Button label="Share" disabled={saving} onPress={() => run(() => share(fileName(game.title)))} />
      <AppText variant="small">
        Only what you see goes along, and only where you send it. None of your notes are on it.
      </AppText>
      <Panel label="On the picture">
        <Field
          label="Say something (optional)"
          placeholder="You have to play this"
          autoCorrect
          autoCapitalize="sentences"
          lines={2}
          maxLength={longestWords}
          value={words}
          onChangeText={(text) => {
            setTyped(text);
            void draft.keep(text);
          }}
        />
        <Chips>
          {partsWithSomething(about).map((part) => (
            <Chip
              key={part}
              role="checkbox"
              label={friendParts[part]}
              selected={!leftOut.includes(part)}
              onPress={() => void toggle(part)}
            />
          ))}
        </Chips>
        {game.hidesProgress && (
          <AppText variant="small">Progress is hidden for this game, so percentages stay off.</AppText>
        )}
      </Panel>
    </Screen>
  );
}

const styles = StyleSheet.create({
  picture: { width: '100%', maxWidth: 420, alignSelf: 'center' },
});
