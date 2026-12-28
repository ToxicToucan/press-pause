import { router } from 'expo-router';
import { useState } from 'react';

import { AppText } from '@/components/app-text';
import { BackLink } from '@/components/back-link';
import { Chip, Chips } from '@/components/chip';
import { LinkRow } from '@/components/link-row';
import { Panel } from '@/components/panel';
import { Screen } from '@/components/screen';
import { SwitchRow } from '@/components/switch-row';
import { useTurn } from '@/components/use-turn';
import { shelfLooks, type ShelfLook } from '@/domain/bookcase';
import { useJournal, useShelfStyle } from '@/state/journal-provider';

const about: Record<ShelfLook, string> = {
  shelves: 'Games stand in a bookcase. Tap one twice to turn it, hold it to move it.',
  cozy: 'The same bookcase, a little livelier. The last book on a shelf may lean.',
  simple: 'Covers in rows, without boards.',
};

/** Everything about the bookcase on Home, in one place. */
export default function ShelvesScreen() {
  const { settings } = useJournal();
  const style = useShelfStyle();
  const turn = useTurn();
  const [failed, setFailed] = useState(false);
  if (!style) return <Screen />;
  const { look, hasSections, hasNames } = style;
  const choose = (next: ShelfLook) => {
    setFailed(false);
    settings.set('shelfLook', next).catch(() => setFailed(true));
  };
  return (
    <Screen>
      <BackLink onPress={() => (router.canGoBack() ? router.back() : router.replace('/look'))} />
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
              onPress={() => choose(one)}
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
          <AppText variant="small">
            Genres with two games or more get a section, on shelves with six games or more. Spines and stacks always
            show their names.
          </AppText>
        </Panel>
      )}
      {look !== 'simple' && (
        <Panel label="More bookcases">
          <LinkRow label="Collections" onPress={() => router.push('/collections')} />
          <AppText variant="small">
            Each collection is a bookcase of its own, and so are your favorites. Their names stay at the top of Home.
          </AppText>
        </Panel>
      )}
    </Screen>
  );
}
