import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Field } from '@/components/field';
import { FormScreen, Problem, useSave } from '@/components/form-screen';
import { Panel } from '@/components/panel';
import { isDrawn, PixelEmoji } from '@/components/pixel-emoji';
import { Screen } from '@/components/screen';
import { useUndo } from '@/components/undo';
import { backTo } from '@/components/world-links';
import { longestTabName, readEmoji, type OwnTab, type OwnTabDetails } from '@/domain/own-tab';
import { useGame, useJournal, useOwnTabs, useTabIdeas } from '@/state/journal-provider';
import { borderWidth, space, useStyles, useTheme, type Theme } from '@/theme';

const suggestions = Array.from('🗝⚔🛡💀🏆🗺💎🔥⭐❤👾🧙🐉🎵🌙💣🔮🧭🧪👻💰🔨🏹📖🎣🍄🕷👑🎯📷🐟🍳');

/** Makes a tab for one game, or changes one: a name and an emoji. */
export default function TabFormScreen() {
  const { id, tab: tabId } = useLocalSearchParams<{ id: string; tab?: string }>();
  const game = useGame(id);
  const own = useOwnTabs(id);
  const ideas = useTabIdeas(id);
  if (!game || !own || !ideas) return <Screen />;
  const tab = own.find((other) => other.id === tabId);
  return <TabForm key={tab?.id} gameId={id} gameTitle={game.title} tab={tab} ideas={ideas} />;
}

type Props = { gameId: string; gameTitle: string; tab?: OwnTab; ideas: OwnTabDetails[] };

function TabForm({ gameId, gameTitle, tab, ideas }: Props) {
  const { ownTabs } = useJournal();
  const { colors, dark } = useTheme();
  const styles = useStyles(makeStyles);
  const offerUndo = useUndo();
  const { saving, problem, run, clearProblem } = useSave();
  const [name, setName] = useState(tab?.name ?? '');
  const [emoji, setEmoji] = useState(tab?.emoji ?? suggestions[0]);
  const [unknown, setUnknown] = useState(false);
  const close = () => backTo(() => router.replace({ pathname: '/game/[id]', params: { id: gameId } }));

  const pick = (next: string) => {
    setEmoji(next);
    setUnknown(false);
    clearProblem();
  };
  const save = (details: OwnTabDetails) =>
    run(async () => {
      const saved = await ownTabs.save(gameId, tab?.id ?? null, details);
      if (tab) close();
      // A new tab opens right away.
      else router.dismissTo({ pathname: '/game/[id]', params: { id: gameId, tab: saved } });
    });
  const remove = (old: OwnTab) =>
    run(async () => {
      await ownTabs.remove(old.id);
      offerUndo(`Deleted the ${old.name} tab`, () => ownTabs.restore(old.id));
      close();
    });

  const tint = dark ? colors.mainTitle : colors.accent;
  return (
    <FormScreen title={gameTitle} onCancel={close}>
      <Panel main label={tab ? 'Change tab' : 'New tab'}>
        <Field
          label="Tab name"
          autoFocus={!tab}
          autoCapitalize="sentences"
          placeholder="Recipes, Theories, Builds"
          maxLength={longestTabName}
          value={name}
          onChangeText={(text) => {
            setName(text);
            clearProblem();
          }}
        />
        <View style={styles.emoji}>
          <View style={styles.preview}>
            <PixelEmoji emoji={emoji} color={tint} size={44} />
          </View>
          <View style={styles.typed}>
            <Field
              label="Emoji"
              mic={false}
              value={emoji}
              onChangeText={(text) => {
                if (!text.trim()) return;
                const next = readEmoji(text, isDrawn);
                if (next) pick(next);
                else setUnknown(true);
              }}
            />
          </View>
        </View>
        <AppText variant="small" accessibilityLiveRegion="polite">
          {unknown
            ? 'That one has no pixel version. Try another emoji.'
            : 'Type any emoji from your keyboard, or tap one below. It takes the color of your theme.'}
        </AppText>
        <View style={styles.grid}>
          {suggestions.map((other) => (
            <Pressable
              key={other}
              accessibilityRole="radio"
              accessibilityState={{ checked: other === emoji }}
              aria-checked={other === emoji}
              accessibilityLabel={other}
              onPress={() => pick(other)}
              style={({ pressed }) => [
                styles.choice,
                other === emoji && styles.picked,
                pressed && styles.pressed,
              ]}>
              <PixelEmoji emoji={other} color={other === emoji ? tint : colors.onSurfaceRaised} />
            </Pressable>
          ))}
        </View>
        <Problem text={problem} />
        <Button label="Save" disabled={saving || !name.trim()} onPress={() => save({ name, emoji })} />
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
          <Button label="Delete this tab" kind="quiet" disabled={saving} onPress={() => remove(tab)} />
          <AppText variant="small">What you filed in it stays in Journal.</AppText>
        </>
      )}
    </FormScreen>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    emoji: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md },
    preview: {
      width: 60,
      height: 60,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth,
      borderColor: colors.accent,
      backgroundColor: colors.background,
    },
    typed: { flex: 1 },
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
    picked: { borderColor: colors.accent, backgroundColor: colors.surface },
    idea: { flexDirection: 'row', gap: space.sm, paddingHorizontal: space.md },
    pressed: { opacity: 0.6 },
  });
