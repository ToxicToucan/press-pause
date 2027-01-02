/** Picks the layout of one game. */

import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { leaveToGame } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { BackLink } from '@/components/tabs/back-link';
import { Button } from '@/components/ui/button';
import { CheckRow } from '@/components/ui/check-row';
import { Field } from '@/components/writing/field';
import { Problem, useSave } from '@/components/page/form-screen';
import { LayoutChoices } from '@/components/game/layout-choices';
import { MissingGame } from '@/components/ui/missing-game';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { useUndo } from '@/components/ui/undo';
import {
  applyLayout,
  isLayoutNameTaken,
  layoutFrom,
  layoutOf,
  longestLayoutName,
  type LayoutChoice,
} from '@/domain/games/layouts';
import { useJournal } from '@/state/journal-context';
import { useLayouts } from '@/state/preferences';
import { useGame, useOwnTabs } from '@/state/records';
import { dropLayout, keepLayout } from '@/state/own-layouts';

/** The layout of one game: pick another one, or keep what the player made of it. */
export default function LayoutScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const journal = useJournal();
  const game = useGame(id);
  const ownTabs = useOwnTabs(id);
  const layouts = useLayouts();
  const offerUndo = useUndo();
  const { saving, problem, run, clearProblem } = useSave();
  /** Null until the player wants to save the layout. */
  const [name, setName] = useState<string | null>(null);
  if (game === null) return <MissingGame />;
  if (!game || !ownTabs || !layouts) return <Screen />;

  const { choices, shared, starting } = layouts;
  const { games, settings } = journal;
  const current = layoutOf(game, choices, shared);
  const goBack = () => leaveToGame(id);

  // What a layout means for this game. Its own tabs stay, whichever layout is picked.
  const lookOf = (layout: Parameters<typeof applyLayout>[0]) =>
    applyLayout(layout, {
      shared,
      genre: game.genre,
      game,
      own: ownTabs.map((tab) => tab.id),
    });
  const pick = (layout: LayoutChoice) => {
    if (layout.id === current?.id) return goBack();
    const { sections, tabs, tabOrder, startingTabs } = game;
    void run(async () => {
      await games.setLook(id, lookOf(layout));
      offerUndo(`${layout.name} layout. Everything you wrote is still there`, () =>
        games.setLook(id, { sections, tabs, tabOrder, startingTabs }),
      );
      goBack();
    });
  };
  const remove = (layout: LayoutChoice) =>
    run(async () => {
      const undo = await dropLayout(journal, layouts, layout.name);
      offerUndo(`Deleted ${layout.name}. Games that use it stay as they are`, undo);
    });
  const keep = (typed: string) =>
    run(async () => {
      const layout = layoutFrom(typed, game, shared);
      await keepLayout(journal, layouts, layout);
      // The game has it from now on, with its tabs as part of the layout and not as changes.
      await games.setLook(id, lookOf(layout));
      setName(null);
      offerUndo(`${layout.name} is one of your layouts now`, () => dropLayout(journal, layouts, layout.name));
    });
  const isTaken = name !== null && isLayoutNameTaken(name, choices);

  return (
    <Screen>
      <BackLink onPress={goBack} />
      <View>
        <AppText variant="screenTitle">Layout</AppText>
        <AppText variant="small" tone="onBackground">
          {game.title}
        </AppText>
      </View>
      <Panel main label="Pick a layout" note={current ? undefined : 'Changed'}>
        <Problem text={problem} />
        <AppText variant="small">
          {current
            ? 'Only the page changes. Everything you wrote stays, and so does a tab with something in it.'
            : 'You changed this page yourself. A layout sets up its boxes and tabs again. Everything you wrote stays.'}
        </AppText>
        <LayoutChoices
          choices={choices}
          shared={shared}
          genre={game.genre}
          picked={current?.id ?? null}
          onPick={pick}
          onRemove={(layout) => void remove(layout)}
        />
      </Panel>
      {current ? (
        <Panel label="New games">
          <CheckRow
            label="Start new games this way"
            checked={starting.id === current.id}
            onPress={() =>
              void run(() => settings.set('startingLayout', starting.id === current.id ? '' : current.id))
            }
          />
        </Panel>
      ) : (
        <Panel label="Your own layout">
          {name === null ? (
            <Button label="Save my changes as a layout" kind="quiet" onPress={() => setName('')} />
          ) : (
            <>
              <Field
                label="Name of your layout"
                autoFocus
                autoCapitalize="sentences"
                maxLength={longestLayoutName}
                value={name}
                onChangeText={(text) => {
                  setName(text);
                  clearProblem();
                }}
              />
              {isTaken && <AppText variant="small">There is one with that name already.</AppText>}
              <Button
                label="Save"
                accessibilityLabel="Save the layout"
                disabled={saving || isTaken}
                why={!isTaken && !name.trim() && 'Give it a name first.'}
                onPress={() => void keep(name)}
              />
            </>
          )}
          <AppText variant="small">
            It keeps which boxes show, their order and the tabs. Tabs you made yourself stay with this game.
          </AppText>
        </Panel>
      )}
    </Screen>
  );
}
