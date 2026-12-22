import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';

import { ValidationError } from '@/domain/errors';
import {
  genres,
  ownerships,
  parseReleaseYear,
  type Game,
  type GameDetails,
  type Genre,
  type Ownership,
} from '@/domain/game';
import { likelyDuplicates } from '@/domain/library';
import { fillIn, type FoundGame } from '@/domain/lookup';
import { useGames } from '@/state/journal-provider';
import { hasLookup } from '@/state/lookup';
import { space, useStyles, type Theme } from '@/theme';

import { AppText } from './app-text';
import { Button } from './button';
import { Chip, Chips } from './chip';
import { Choices } from './choices';
import { Field } from './field';
import { describeGame, openGame } from './game-card';
import { GameLookup } from './game-lookup';
import { Panel } from './panel';
import { Screen } from './screen';

type Props = {
  heading: string;
  /** Left out when adding. */
  game?: Game;
  onCancel: () => void;
  /** `found` is the game the player picked in the lookup, if any. */
  onSave: (details: GameDetails, found: FoundGame | null) => Promise<void>;
};

/** Adding needs a title and nothing else, so the rest starts folded away. */
export function GameForm({ heading, game, onCancel, onSave }: Props) {
  const styles = useStyles(makeStyles);
  const games = useGames();
  const [title, setTitle] = useState(game?.title ?? '');
  const [officialTitle, setOfficialTitle] = useState(game?.officialTitle ?? '');
  const [platform, setPlatform] = useState(game?.platform ?? '');
  const [region, setRegion] = useState(game?.region ?? '');
  const [releaseYear, setReleaseYear] = useState(game?.releaseYear ? String(game.releaseYear) : '');
  const [ownership, setOwnership] = useState<Ownership | null>(game?.ownership ?? null);
  const [genre, setGenre] = useState<Genre | null>(game?.genre ?? null);
  const [showMore, setShowMore] = useState(Boolean(game));
  const [found, setFound] = useState<FoundGame | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // State updates too late to stop a fast double tap, so a ref guards the save.
  const busy = useRef(false);

  const twins = likelyDuplicates(games ?? [], [title, officialTitle]).filter(({ id }) => id !== game?.id);

  const change = (set: (text: string) => void) => (text: string) => {
    set(text);
    setProblem(null);
  };

  function pick(match: FoundGame) {
    const filled = fillIn(match, game);
    setFound(match);
    setTitle(filled.title);
    setOfficialTitle(filled.officialTitle);
    setPlatform(filled.platform);
    setReleaseYear(filled.releaseYear);
    setGenre(filled.genre);
    setShowMore(true);
    setProblem(null);
  }

  async function save() {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setProblem(null);
    try {
      const year = parseReleaseYear(releaseYear);
      await onSave({ title, officialTitle, platform, region, releaseYear: year, ownership, genre }, found);
    } catch (error) {
      setProblem(
        error instanceof ValidationError
          ? error.message
          : "That didn't save. What you typed is still here, so you can try again.",
      );
      busy.current = false;
      setSaving(false);
    }
  }

  const hint = game ? null : 'Call it whatever you like. Nothing else is needed.';
  return (
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <Pressable accessibilityRole="button" onPress={onCancel} hitSlop={12} style={styles.cancel}>
          <AppText tone="link">Cancel</AppText>
        </Pressable>
        <AppText variant="screenTitle">{heading}</AppText>
        <Panel main label="Title">
          <Field
            label="Game title"
            hideLabel
            large
            autoFocus={!game}
            autoCapitalize="words"
            placeholder="Title"
            returnKeyType="done"
            submitBehavior="submit"
            value={title}
            onChangeText={change(setTitle)}
            onSubmitEditing={save}
          />
          {(problem || hint) && (
            <AppText variant="small" tone={problem ? 'danger' : undefined} accessibilityLiveRegion="polite">
              {problem ?? hint}
            </AppText>
          )}
          {twins.length > 0 && (
            <View style={styles.twins}>
              <AppText variant="small" tone="text">
                Already in your library. You can still save this as a separate game.
              </AppText>
              {twins.slice(0, 3).map((twin) => (
                <Pressable
                  key={twin.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Open ${twin.title}, ${describeGame(twin)}`}
                  onPress={() => openGame(twin.id)}
                  style={styles.twin}>
                  <AppText bold>{twin.title}</AppText>
                  <AppText variant="small">{describeGame(twin)}</AppText>
                </Pressable>
              ))}
            </View>
          )}
          {hasLookup && <GameLookup words={title.trim()} onPick={pick} />}
          <Button label={saving ? 'Saving' : 'Save'} disabled={saving || !title.trim()} onPress={save} />
        </Panel>

        {showMore ? (
          <Panel label="Details">
            {found && found.releases.length > 1 && (
              <View style={styles.releases}>
                <AppText variant="small">Which one is yours?</AppText>
                <Chips accessibilityRole="radiogroup">
                  {found.releases.map((release) => (
                    <Chip
                      key={release.platform}
                      role="radio"
                      label={[release.platform, release.year].filter(Boolean).join(', ')}
                      selected={platform === release.platform}
                      onPress={() => {
                        setPlatform(release.platform);
                        setReleaseYear(String(release.year ?? found.year ?? ''));
                      }}
                    />
                  ))}
                </Chips>
              </View>
            )}
            <Field
              label="Platform"
              placeholder="Switch, PS2, PC"
              value={platform}
              onChangeText={change(setPlatform)}
            />
            <Field
              label="Release year"
              placeholder="2004"
              keyboardType="number-pad"
              maxLength={4}
              value={releaseYear}
              onChangeText={change(setReleaseYear)}
            />
            <Field
              label="Region"
              placeholder="Japan, Europe"
              value={region}
              onChangeText={change(setRegion)}
            />
            <Field
              label="Official title, if you call it something else"
              autoCapitalize="words"
              value={officialTitle}
              onChangeText={change(setOfficialTitle)}
            />
            <Choices
              label="Genre, which also picks the picture"
              none="Any"
              options={genres}
              value={genre}
              onChange={setGenre}
            />
            <Choices label="Your copy" options={ownerships} value={ownership} onChange={setOwnership} />
          </Panel>
        ) : (
          <Button label="More details" kind="quiet" onPress={() => setShowMore(true)} />
        )}
      </Screen>
    </KeyboardAvoidingView>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    fill: { flex: 1, backgroundColor: colors.background },
    cancel: { alignSelf: 'flex-start' },
    releases: { gap: space.xs },
    twins: { gap: space.xs },
    twin: { minHeight: 44, justifyContent: 'center' },
  });
