/** The settings for the bookcase. */

import { router } from 'expo-router';
import { useState } from 'react';

import { leavePage } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { BackLink } from '@/components/tabs/back-link';
import { Chip, Chips } from '@/components/ui/chip';
import { LinkRow } from '@/components/ui/link-row';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { SwitchRow } from '@/components/ui/switch-row';
import { useSwitchSetting } from '@/components/ui/use-switch-setting';
import { hasConsoleJokes } from '@/config/console-names';
import { shelfLooks, type ShelfLook } from '@/domain/shelves/bookcase';
import { useJournal } from '@/state/journal-context';
import {
  turnHints,
  useConsoleJokes,
  useShelfMatches,
  useShelfStyle,
  useTurnHints,
  type TurnHints,
} from '@/state/preferences';

const about: Record<ShelfLook, string> = {
  shelves:
    'Games stand in a bookcase. Tap one to hold it up, hold it to move it. Let go, and swipe over it to turn it.',
  simple: 'Covers in rows, without boards.',
};

/** Everything about the bookcase on Home, in one place. */
export default function ShelvesScreen() {
  const { settings } = useJournal();
  const style = useShelfStyle();
  const turn = useSwitchSetting();
  const jokes = useConsoleJokes();
  const matches = useShelfMatches();
  const hints = useTurnHints();
  const [failed, setFailed] = useState(false);
  if (!style) return <Screen />;
  const { look, hasSections, hasNames } = style;
  const save = (setting: 'shelfLook' | 'turnHint', next: string) => {
    setFailed(false);
    settings.set(setting, next).catch(() => setFailed(true));
  };
  const chooseHints = async (next: TurnHints) => {
    // The first few times begin again.
    if (next === 'few') await settings.setQuietly('turnHintsSeen', '0').catch(() => undefined);
    save('turnHint', next);
  };
  return (
    <Screen>
      <BackLink onPress={() => leavePage('/look')} />
      <AppText variant="screenTitle">Shelves</AppText>
      <Panel main label="Games on Home">
        {failed && <AppText tone="danger">That didn&apos;t save. Try again.</AppText>}
        <Chips accessibilityRole="radiogroup">
          {(Object.keys(shelfLooks) as ShelfLook[]).map((one) => (
            <Chip
              key={one}
              role="radio"
              label={shelfLooks[one]}
              selected={one === look}
              onPress={() => save('shelfLook', one)}
            />
          ))}
        </Chips>
        <AppText variant="small">{about[look]}</AppText>
      </Panel>
      {look !== 'simple' && (
        <Panel label="On the shelves">
          <SwitchRow
            label="Dividers for genres"
            hint="On a shelf with six games or more, genres with two or more get a section."
            on={hasSections}
            onChange={(on) => turn('shelfSections', on)}
          />
          <SwitchRow
            label="Names under covers"
            hint="Spines and stacks always show their names."
            on={hasNames}
            onChange={(on) => turn('shelfNames', on)}
          />
          {hasConsoleJokes && (
            <SwitchRow
              label="Joke names for consoles"
              hint="Made-up names and logos on the boxes. The real system is still on each cover and back."
              on={jokes}
              onChange={(on) => turn('consoleJokes', on)}
            />
          )}
          <AppText variant="small">
            A spine can have a picture of your own. Open the game, tap the three dots, then Change picture.
          </AppText>
        </Panel>
      )}
      {look !== 'simple' && (
        <Panel label="Turning games">
          <AppText variant="small">
            Hold a game and let go. Then swipe over it: cover, spine, lying down. A game that you put down can
            show that with a small movement.
          </AppText>
          <Chips accessibilityRole="radiogroup">
            {(Object.keys(turnHints) as TurnHints[]).map((one) => (
              <Chip
                key={one}
                role="radio"
                label={turnHints[one]}
                selected={one === hints?.when}
                onPress={() => void chooseHints(one)}
              />
            ))}
          </Chips>
          <SwitchRow
            label="Match neighbors"
            hint="Dropped between two spines, a game stands as a spine too."
            on={matches}
            onChange={(on) => turn('shelfMatches', on)}
          />
        </Panel>
      )}
      {look !== 'simple' && (
        <Panel label="More bookcases">
          <LinkRow label="Collections" onPress={() => router.push('/collections')} />
          <AppText variant="small">
            Each collection is a bookcase of its own, and so are your favorites. Their names stay at the top
            of Home.
          </AppText>
        </Panel>
      )}
    </Screen>
  );
}
