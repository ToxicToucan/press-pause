/** The menu of the picture at the top of a game's page. */

import { router } from 'expo-router';

import type { Game } from '@/domain/games/game';
import { useJournal } from '@/state/journal-context';
import { gamePictures, useGamePicture, type GamePicture } from '@/state/preferences';

import { AppText } from '@/components/ui/app-text';
import { Chip, Chips } from '@/components/ui/chip';
import { Menu } from '@/components/ui/menu';
import { PageColorChoices } from '@/components/game/page-colors';
import { useUndo } from '@/components/ui/undo';

export const changePicture = (id: string) => router.push({ pathname: '/game/[id]/picture', params: { id } });

type Props = {
  game: Game;
  onClose: () => void;
  /** Left out when the picture is one of the built-in drawings, which always fit. */
  onMove?: () => void;
  onReset?: () => void;
};

/** What can be done with the picture at the top of a game's page. */
export function BannerMenu({ game, onClose, onMove, onReset }: Props) {
  const { id, title } = game;
  const { settings } = useJournal();
  const picture = useGamePicture();
  const offer = useUndo();

  // This changes the picture on every game, so the message says that.
  const pick = (next: GamePicture) => {
    onClose();
    if (!picture || next === picture) return;
    settings.set('gamePicture', next).then(
      () => offer(`${gamePictures[next]} for every game`, () => settings.set('gamePicture', picture)),
      () => offer("That didn't save", () => settings.set('gamePicture', next), 'Try again'),
    );
  };

  return (
    <Menu
      title={title}
      onClose={onClose}
      items={[
        ...(onMove ? [{ label: 'Move picture', onPress: onMove }] : []),
        { label: 'Change picture', onPress: () => changePicture(id) },
        ...(onReset ? [{ label: 'Reset position', onPress: onReset }] : []),
      ]}>
      <AppText variant="small">Where the picture goes, on every game</AppText>
      <Chips accessibilityRole="radiogroup">
        {(Object.keys(gamePictures) as GamePicture[]).map((name) => (
          <Chip
            key={name}
            role="radio"
            label={gamePictures[name]}
            selected={name === picture}
            onPress={() => pick(name)}
          />
        ))}
      </Chips>
      <PageColorChoices game={game} onPick={onClose} />
    </Menu>
  );
}
