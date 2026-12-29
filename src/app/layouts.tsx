/** Picks the layout for new games. */

import { router } from 'expo-router';

import { AppText } from '@/components/ui/app-text';
import { BackLink } from '@/components/tabs/back-link';
import { Problem, useSave } from '@/components/page/form-screen';
import { LayoutChoices } from '@/components/game/layout-choices';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { useUndo } from '@/components/ui/undo';
import { useJournal } from '@/state/journal-context';
import { useLayouts } from '@/state/preferences';
import { dropLayout } from '@/state/own-layouts';

/** The layout new games start with. The ones that are there already stay as they are. */
export default function LayoutsScreen() {
  const journal = useJournal();
  const layouts = useLayouts();
  const offerUndo = useUndo();
  const { problem, run } = useSave();
  if (!layouts) return <Screen />;
  return (
    <Screen>
      <BackLink onPress={() => (router.canGoBack() ? router.back() : router.replace('/game-page'))} />
      <AppText variant="screenTitle">Layout for new games</AppText>
      <Panel main label="Start new games with">
        <Problem text={problem} />
        <LayoutChoices
          choices={layouts.choices}
          shared={layouts.shared}
          genre={null}
          picked={layouts.starting.id}
          onPick={({ id }) => void run(() => journal.settings.set('startingLayout', id))}
          onRemove={(layout) =>
            void run(async () => {
              const undo = await dropLayout(journal, layouts, layout.name);
              offerUndo(`Deleted ${layout.name}. Games that use it stay as they are`, undo);
            })
          }
        />
        <AppText variant="small">
          You can pick another one while adding a game. For a game that is there already, tap the three dots
          on its page, then Layout.
        </AppText>
      </Panel>
    </Screen>
  );
}
