/** The form for adding a game or changing its details. */

import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ValidationError } from '@/domain/basics/errors';
import {
  genres,
  parseReleaseYear,
  type Game,
  type GameInput,
  type GameStatus,
  type Genre,
  type PlayState,
} from '@/domain/games/game';
import { applyLayout, type GameLook, type LayoutChoice } from '@/domain/games/layouts';
import { likelyDuplicates } from '@/domain/games/library';
import { aboutOf, fillAbout, fillIn, type About, type FoundGame } from '@/domain/games/lookup';
import { parseRating, type Rating } from '@/domain/games/score';
import { useLayouts } from '@/state/preferences';
import { useGames } from '@/state/records';
import { hasLookup } from '@/state/lookup';
import { useToday } from '@/state/today';
import { space, useStyles, type Theme } from '@/theme';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Chip, Chips } from '@/components/ui/chip';
import { Choices } from '@/components/ui/choices';
import { Field } from '@/components/writing/field';
import { FormScreen, SaveBelow } from '@/components/page/form-screen';
import { describeGame, openGame } from '@/components/library/game-card';
import { Panel } from '@/components/page/panel';
import { RatingInput, type Typing } from '@/components/library/rating-input';
import { StatusChoices } from '@/components/library/status-menu';

import { CopyFields, typedCopy } from './copy-fields';
import { GameLookup } from './game-lookup';
import { LayoutChoices } from './layout-choices';

type Props = {
  heading: string;
  /** Left out when adding, which also asks how far it is and for a rating. Those have their own places later. */
  game?: Game;
  /** What the game is about, when there is something already. */
  description?: string;
  onCancel: () => void;
  /** `found` is the game the player picked in the lookup, if any. */
  onSave: (
    details: GameInput,
    found: FoundGame | null,
    status: Pick<GameStatus, 'playState' | 'rating'>,
    /** Left out when the player picked no layout, so the game gets the one for new games. */
    look?: GameLook,
  ) => Promise<void>;
};

/** Adding needs a title and nothing else, so the rest starts folded away. */
export function GameForm({ heading, game, description, onCancel, onSave }: Props) {
  const styles = useStyles(makeStyles);
  const games = useGames();
  const now = useToday();
  // Every field has its own state, filled with the game when it is changed and empty for a new one.
  const [title, setTitle] = useState(game?.title ?? '');
  const [officialTitle, setOfficialTitle] = useState(game?.officialTitle ?? '');
  const [copy, setCopy] = useState(typedCopy(game));
  const [genre, setGenre] = useState<Genre | null>(game?.genre ?? null);
  const [about, setAbout] = useState<About>({
    description: description ?? '',
    developer: game?.developer ?? '',
    publisher: game?.publisher ?? '',
    players: game?.players ?? '',
  });
  const [playState, setPlayState] = useState<PlayState>(game?.playState ?? 'notStarted');
  const [rating, setRating] = useState<Rating | null>(game?.rating ?? null);
  /** A rating that is typed counts too, also without a tap on Save rating. */
  const [typing, setTyping] = useState<Typing | null>(null);
  const layouts = useLayouts();
  const [layout, setLayout] = useState<LayoutChoice | null>(null);
  const [showMore, setShowMore] = useState(Boolean(game));
  const [found, setFound] = useState<FoundGame | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // State updates too late to stop a fast double tap, so a ref guards the save.
  const busy = useRef(false);

  // Games that might be the same one. The player is told and can still save it.
  const twins = likelyDuplicates(games ?? [], [title, officialTitle]).filter(({ id }) => id !== game?.id);

  // Typing anything clears the message of the last try.
  const change = (set: (text: string) => void) => (text: string) => {
    set(text);
    setProblem(null);
  };

  const write = (key: keyof About) => change((text) => setAbout((now) => ({ ...now, [key]: text })));

  // A game was picked from the lookup. It fills in what is empty and keeps what the player typed.
  function pick(match: FoundGame) {
    const filled = fillIn(match, game);
    setFound(match);
    setTitle(filled.title);
    setOfficialTitle(filled.officialTitle);
    // Looking up a game again, such as for its description, leaves the copy the player has alone.
    if (!game?.platform) setCopy({ ...copy, platform: filled.platform, releaseYear: filled.releaseYear });
    setGenre(game?.genre ?? filled.genre);
    setAbout((now) => fillAbout(now, aboutOf(match), found ? aboutOf(found) : undefined));
    setShowMore(true);
    setProblem(null);
  }

  /** Hands the form over once, however often Save is tapped. */
  async function save() {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setProblem(null);
    try {
      // Checking happens here, on Save. While someone is still typing, a warning would only be in the way.
      const releaseYear = parseReleaseYear(copy.releaseYear);
      await onSave(
        { ...copy, title, officialTitle, releaseYear, genre, ...about },
        found,
        {
          playState,
          rating: typing ? parseRating(typing.typed, typing.picked) : rating,
        },
        layout && layouts ? applyLayout(layout, { shared: layouts.shared, genre }) : undefined,
      );
    } catch (error) {
      setProblem(
        error instanceof ValidationError
          ? error.message
          : "That didn't save. What you typed is still here, so you can try again.",
      );
      // Only after a mistake. When it worked the page is closing, and Save must not work twice.
      busy.current = false;
      setSaving(false);
    }
  }

  const hint = game ? null : 'Call it whatever you like. Nothing else is needed.';
  return (
    <FormScreen
      title=""
      onCancel={onCancel}
      save={{
        problem,
        disabled: saving,
        why: !title.trim() && 'Give the game a title first.',
        onPress: save,
      }}>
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
              You already have this one. You can still save this as a separate game.
            </AppText>
            {twins.slice(0, 3).map((twin) => (
              <Pressable
                key={twin.id}
                accessibilityRole="button"
                accessibilityLabel={`Open ${twin.title}, ${describeGame(twin, now)}`}
                onPress={() => openGame(twin.id)}
                style={styles.twin}>
                <AppText bold>{twin.title}</AppText>
                <AppText variant="small">{describeGame(twin, now)}</AppText>
              </Pressable>
            ))}
          </View>
        )}
        {hasLookup && <GameLookup words={title.trim()} onPick={pick} />}
        <Button
          label={saving ? 'Saving' : 'Save'}
          disabled={saving}
          why={!title.trim() && 'Give the game a title first.'}
          onPress={save}
        />
      </Panel>

      {!game && (
        <Panel label="Status and rating">
          <StatusChoices
            value={playState}
            onChange={(state) => {
              setPlayState(state);
              setProblem(null);
            }}
          />
          <RatingInput
            value={rating}
            onChange={setRating}
            onTyping={(next) => {
              setTyping(next);
              setProblem(null);
            }}
          />
        </Panel>
      )}

      {!game && layouts && (
        <Panel label="Layout">
          <AppText variant="small">How its page starts. You can change it any time.</AppText>
          <LayoutChoices
            choices={layouts.choices}
            shared={layouts.shared}
            genre={genre}
            picked={(layout ?? layouts.starting).id}
            onPick={setLayout}
          />
        </Panel>
      )}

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
                    selected={copy.platform === release.platform}
                    onPress={() =>
                      setCopy({
                        ...copy,
                        platform: release.platform,
                        releaseYear: String(release.year ?? found.year ?? ''),
                      })
                    }
                  />
                ))}
              </Chips>
            </View>
          )}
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
          <Field
            label="What it’s about"
            lines={5}
            autoCorrect
            autoCapitalize="sentences"
            value={about.description}
            onChangeText={write('description')}
          />
          <Field
            label="Developer"
            autoCapitalize="words"
            value={about.developer}
            onChangeText={write('developer')}
          />
          <Field
            label="Publisher"
            autoCapitalize="words"
            value={about.publisher}
            onChangeText={write('publisher')}
          />
          <Field label="Players" placeholder="1-4" value={about.players} onChangeText={write('players')} />
          <CopyFields
            copy={copy}
            onChange={(part) => {
              setCopy({ ...copy, ...part });
              setProblem(null);
            }}
          />
          <SaveBelow
            problem={problem}
            disabled={saving}
            why={!title.trim() && 'Give the game a title first.'}
            onPress={save}
          />
        </Panel>
      ) : (
        <Button label="More details" kind="quiet" onPress={() => setShowMore(true)} />
      )}
    </FormScreen>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    releases: { gap: space.xs },
    twins: { gap: space.xs },
    twin: { minHeight: 44, justifyContent: 'center' },
  });
