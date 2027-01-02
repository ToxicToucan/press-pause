/** The form for the player's own tab. */

import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { leaveToGame } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { EmojiField } from '@/components/writing/emoji-field';
import { Field } from '@/components/writing/field';
import { FormScreen, Problem, useSave } from '@/components/page/form-screen';
import { Panel } from '@/components/page/panel';
import { PixelEmoji } from '@/components/ui/pixel-emoji';
import { Screen } from '@/components/page/screen';
import { useUndo } from '@/components/ui/undo';
import { longestTabName, type OwnTab, type OwnTabDetails } from '@/domain/games/own-tab';
import { useJournal } from '@/state/journal-context';
import { useGame, useOwnTabs, useTabIdeas } from '@/state/records';
import { borderWidth, space, useStyles, useTheme, type Theme } from '@/theme';

const suggestions = Array.from('🗝⚔🛡💀🏆🗺💎🔥⭐❤👾🧙🐉🎵🌙💣🔮🧭🧪👻💰🔨🏹📖🎣🍄🕷👑🎯📷🐟🍳');

/** Makes a tab for one game, or changes one: a name and an emoji. */
export default function TabFormScreen() {
  const { id, tab: tabId, pad } = useLocalSearchParams<{ id: string; tab?: string; pad?: 'yes' }>();
  const game = useGame(id);
  const own = useOwnTabs(id);
  const ideas = useTabIdeas(id);
  if (!game || !own || !ideas) return <Screen />;
  const tab = own.find((other) => other.id === tabId);
  return (
    <TabForm
      key={tab?.id}
      gameId={id}
      gameTitle={game.title}
      tab={tab}
      ideas={ideas}
      isFolder={pad === 'yes'}
    />
  );
}

type Props = { gameId: string; gameTitle: string; tab?: OwnTab; ideas: OwnTabDetails[]; isFolder: boolean };

/** Makes or changes a tab of the player's own. In Notepad mode the same thing is called a folder. */
function TabForm({ gameId, gameTitle, tab, ideas, isFolder }: Props) {
  const { ownTabs } = useJournal();
  const { colors } = useTheme();
  const styles = useStyles(makeStyles);
  const offerUndo = useUndo();
  const { saving, problem, run, clearProblem } = useSave();
  const [name, setName] = useState(tab?.name ?? '');
  const [emoji, setEmoji] = useState(tab?.emoji ?? suggestions[0]);
  const close = () => leaveToGame(gameId);

  const pick = (next: string) => {
    setEmoji(next);
    clearProblem();
  };
  const save = (details: OwnTabDetails) =>
    run(async () => {
      const saved = await ownTabs.save(gameId, tab?.id ?? null, details);
      if (tab) close();
      // A new tab opens right away, where it was made.
      else if (isFolder) router.dismissTo({ pathname: '/notepad', params: { game: gameId, tab: saved } });
      else router.dismissTo({ pathname: '/game/[id]', params: { id: gameId, tab: saved } });
    });
  const remove = (old: OwnTab) =>
    run(async () => {
      await ownTabs.remove(old.id);
      offerUndo(`Deleted the ${old.name} ${isFolder ? 'folder' : 'tab'}`, () => ownTabs.restore(old.id));
      close();
    });

  return (
    <FormScreen
      title={gameTitle}
      onCancel={close}
      save={{
        problem,
        disabled: saving,
        why: !name.trim() && 'Give it a name first.',
        onPress: () => save({ name, emoji }),
      }}>
      <Panel main label={`${tab ? 'Change' : 'New'} ${isFolder ? 'folder' : 'tab'}`}>
        <Field
          label={isFolder ? 'Folder name' : 'Tab name'}
          autoCapitalize="sentences"
          placeholder="Recipes, Theories, Builds"
          maxLength={longestTabName}
          value={name}
          onChangeText={(text) => {
            setName(text);
            clearProblem();
          }}
        />
        <EmojiField label="Emoji" value={emoji} suggestions={suggestions} onChange={pick} />
        {isFolder && <AppText variant="small">In the app it is a tab of this game.</AppText>}
        <Problem text={problem} />
        <Button
          label="Save"
          disabled={saving}
          why={!name.trim() && 'Give it a name first.'}
          onPress={() => save({ name, emoji })}
        />
      </Panel>
      {!tab && ideas.length > 0 && (
        <Panel label="From your other games">
          <View style={styles.grid}>
            {ideas.map((idea) => (
              <Pressable
                key={idea.name}
                accessibilityRole="button"
                accessibilityLabel={`Add the ${idea.name} tab here too`}
                disabled={saving}
                onPress={() => save(idea)}
                style={({ pressed }) => [styles.choice, styles.idea, pressed && styles.pressed]}>
                <PixelEmoji emoji={idea.emoji} color={colors.onSurfaceRaised} />
                <AppText variant="control" tone="onSurfaceRaised">
                  {idea.name}
                </AppText>
              </Pressable>
            ))}
          </View>
        </Panel>
      )}
      {tab && (
        <>
          <Button
            label={`Delete this ${isFolder ? 'folder' : 'tab'}`}
            kind="quiet"
            disabled={saving}
            onPress={() => remove(tab)}
          />
          <AppText variant="small">What you filed in it stays in Journal.</AppText>
        </>
      )}
    </FormScreen>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
    choice: {
      minWidth: 44,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth,
      borderColor: colors.panelLine,
      backgroundColor: colors.surfaceRaised,
    },
    idea: { flexDirection: 'row', gap: space.sm, paddingHorizontal: space.md },
    pressed: { opacity: 0.6 },
  });
