/** What a page shows when its game, or what it is about, is gone. */

import { router } from 'expo-router';
import type { ReactNode } from 'react';

import { mainTabs } from '@/config/main-tabs';
import { useGame } from '@/state/records';

import { AppText } from './app-text';
import { Button } from './button';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';

/** What a page about something says once that is gone, such as after Undo. */
export const GoneNotice = ({ text }: { text: string }) => (
  <Panel main label="Not here">
    <AppText tone="textMuted">{text}</AppText>
  </Panel>
);

/** What a page of a game says when the game was deleted, or a restored backup doesn't have it. */
export const MissingGame = () => (
  <Screen>
    <AppText variant="screenTitle">This game isn&apos;t in your library</AppText>
    <Panel main label="Not here">
      <AppText>If you deleted it, Options, Deleted can bring it back.</AppText>
      <Button label={`Go to ${mainTabs.index}`} onPress={() => router.dismissTo('/')} />
    </Panel>
  </Screen>
);

/** A page that needs its game. Without this it would stay empty, with no way out. */
export const NeedsGame = ({ gameId, children }: { gameId: string; children: ReactNode }) =>
  useGame(gameId) === null ? <MissingGame /> : children;
