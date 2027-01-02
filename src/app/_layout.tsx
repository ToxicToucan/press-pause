/**
 * The app starts here. It loads the fonts, opens the journal, puts on the theme, and lists every
 * page with how it opens. A file in this folder is a page, and its name is the page's address:
 * game/[id]/recap.tsx is /game/<some id>/recap.
 */

import { IBMPlexMono_400Regular } from '@expo-google-fonts/ibm-plex-mono/400Regular';
import { IBMPlexMono_400Regular_Italic } from '@expo-google-fonts/ibm-plex-mono/400Regular_Italic';
import { IBMPlexMono_600SemiBold } from '@expo-google-fonts/ibm-plex-mono/600SemiBold';
import { useFonts } from 'expo-font';
import {
  DarkTheme,
  DefaultTheme,
  SplashScreen,
  Stack,
  ThemeProvider,
  type ErrorBoundaryProps,
} from 'expo-router';
import { useMemo } from 'react';
import { useColorScheme } from 'react-native';

import { thisDevice } from '@/config/desktop';
import DepartureMono_400Regular from '@/assets/fonts/DepartureMono-Regular.otf';
import FusionPixel12_Regular from '@/assets/fonts/fusion-pixel/fusion-pixel-12px-proportional-ja.ttf';
import SlantPixel12_Regular from '@/assets/fonts/slant-pixel/slant-pixel-12px.ttf';
import { ClockStripProvider } from '@/components/tabs/clock-strip';
import { SheetContext } from '@/components/writing/above-keyboard';
import { ErrorScreen } from '@/components/ui/error-screen';
import { NeedsGame } from '@/components/ui/missing-game';
import { InPageColors } from '@/components/game/page-colors';
import { PlayWatcher } from '@/components/session/pc-timer';
import { AboveSessionBar } from '@/components/session/session-bar';
import { SiriOpener } from '@/components/sharing/siri-opener';
import { ShareOpener } from '@/components/sharing/share-opener';
import { SyncNews } from '@/components/sync/sync-news';
import { ShownSessionProvider } from '@/components/session/shown-session';
import { StripBackPage } from '@/components/tabs/strip-back';
import { TourCard } from '@/components/tour/tour';
import { TourProvider } from '@/components/tour/tour-spot';
import { MouseAndKeyboard } from '@/components/touch/mouse-and-keyboard';
import { useBinSwitch } from '@/components/touch/trash-bin';
import { UndoProvider } from '@/components/ui/undo';
import { NewerJournalError } from '@/domain/basics/errors';
import { useLockColors } from '@/state/app-lock';
import { useFeedbackSettings } from '@/state/haptics';
import { useAwakeWhilePlaying } from '@/state/keep-awake';
import { JournalProvider } from '@/state/journal-provider';
import { useBuzz, useEasyText, useSavedTheme, useSoundsOn, useTrashBinOn } from '@/state/preferences';
import { useSounds } from '@/state/sounds';
import { canSync } from '@/state/sync/sync';
import { easyText, pixelText, resolveTheme, ThemeContext } from '@/theme';

void SplashScreen.preventAutoHideAsync();

const hideSplash = () => {
  void SplashScreen.hideAsync();
};

/** Shown instead of a page that broke. Expo Router looks for a function with exactly this name. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <ErrorScreen
      title="Something went wrong"
      message={`This screen stopped working. Everything you already saved is still on this ${thisDevice}.`}
      detail={error.message}
      onRetry={() => void retry()}
    />
  );
}

/** Shown when the journal can't be opened. A journal from a newer version is a problem of its own. */
function renderOpenError(error: Error, retry: () => void) {
  return error instanceof NewerJournalError ? (
    <ErrorScreen
      title="Your journal needs a newer app"
      message="It was last opened by a newer version. Update the app to read it. Nothing has been changed."
      detail={error.message}
      onRetry={retry}
    />
  ) : (
    <ErrorScreen
      title="Your journal didn't open"
      message={`Nothing has been deleted. Check that your ${thisDevice} has free space, then try again.`}
      detail={error.message}
      onRetry={retry}
    />
  );
}

/** Everything below here uses the saved theme and changes at once when it does. */
function Navigation() {
  const choice = useSavedTheme();
  const phoneIsDark = useColorScheme() === 'dark';
  const easy = useEasyText();
  useFeedbackSettings(useBuzz());
  useSounds(useSoundsOn());
  useBinSwitch(useTrashBinOn());
  useAwakeWhilePlaying();
  const theme = useMemo(
    () => choice && { ...resolveTheme(choice, phoneIsDark), ...(easy ? easyText : pixelText) },
    [choice, phoneIsDark, easy],
  );
  useLockColors(theme);
  if (!theme || easy === undefined) return null;

  const { colors } = theme;
  const base = theme.dark ? DarkTheme : DefaultTheme;
  const navigationTheme = {
    ...base,
    colors: {
      ...base.colors,
      background: colors.background,
      card: colors.background,
      border: colors.line,
      text: colors.text,
      primary: colors.accent,
    },
  };
  return (
    <ThemeContext value={theme}>
      <ThemeProvider value={navigationTheme}>
        <ShownSessionProvider>
          <UndoProvider below={<TourCard at="bottom" />}>
            <Stack
              // A modal covers the page and its bar.
              screenLayout={({ children, options, route }) => {
                const { id } = (route.params ?? {}) as { id?: string };
                const isGame = route.name === 'game/[id]/index';
                // The game's own page does this itself, because the list beside it keeps the theme.
                const page =
                  id && !isGame && route.name.startsWith('game/[id]/') ? (
                    <InPageColors gameId={id}>
                      <StripBackPage>
                        <NeedsGame gameId={id}>{children}</NeedsGame>
                      </StripBackPage>
                    </InPageColors>
                  ) : isGame || route.name === '(tabs)' ? (
                    children
                  ) : (
                    <StripBackPage>{children}</StripBackPage>
                  );
                // The main tabs put the bar next to their own buttons.
                if (route.name === '(tabs)') return page;
                return options.presentation?.toLowerCase().includes('modal') ? (
                  <SheetContext value={options.presentation === 'modal'}>{page}</SheetContext>
                ) : (
                  <AboveSessionBar
                    // These pages show the clock themselves.
                    hiddenFor={isGame || route.name === 'game/[id]/focus' ? id : undefined}>
                    {page}
                  </AboveSessionBar>
                );
              }}
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: colors.background },
                // Swipe back from anywhere, not only from the edge.
                fullScreenGestureEnabled: true,
                // The navigator owns this on iPhone, so a StatusBar component is ignored.
                statusBarStyle: theme.statusBar,
              }}>
              <Stack.Screen name="(tabs)" />
              <Stack.Screen
                name="game/[id]/index"
                // From its box the case is open behind it, in the color of this page.
                options={({ route }) =>
                  (route.params as { from?: string } | undefined)?.from === 'box'
                    ? { animation: 'fade', animationDuration: 180 }
                    : {}
                }
              />
              <Stack.Screen name="game/[id]/edit" options={{ presentation: 'modal' }} />
              <Stack.Screen name="game/[id]/write" options={{ presentation: 'modal' }} />
              {/* The whole screen, because a sheet would come down while a line is drawn. */}
              <Stack.Screen
                name="game/[id]/draw"
                options={{ presentation: 'fullScreenModal', gestureEnabled: false }}
              />
              <Stack.Screen name="game/[id]/tab-form" options={{ presentation: 'modal' }} />
              <Stack.Screen name="game/[id]/start" options={{ presentation: 'modal' }} />
              <Stack.Screen name="game/[id]/goals" options={{ presentation: 'modal' }} />
              <Stack.Screen name="game/[id]/stop" options={{ presentation: 'modal' }} />
              <Stack.Screen name="game/[id]/going" options={{ presentation: 'modal' }} />
              <Stack.Screen name="game/[id]/recap" />
              {/* Only from the edge, because a finger moves the map there. */}
              <Stack.Screen name="game/[id]/focus" options={{ fullScreenGestureEnabled: false }} />
              {/* Only from the edge, because a finger slides along the strip there. */}
              <Stack.Screen name="game/[id]/timeline" options={{ fullScreenGestureEnabled: false }} />
              <Stack.Screen name="game/[id]/listen" />
              <Stack.Screen name="game/[id]/read" />
              <Stack.Screen name="voice" />
              <Stack.Screen name="game/[id]/rating" options={{ presentation: 'modal' }} />
              <Stack.Screen name="game/[id]/thoughts" options={{ presentation: 'modal' }} />
              <Stack.Screen name="game/[id]/picture" options={{ presentation: 'modal' }} />
              {/* Dragging the picture down must not close the page. */}
              <Stack.Screen
                name="game/[id]/crop"
                options={{ presentation: 'modal', gestureEnabled: false }}
              />
              <Stack.Screen name="game/[id]/months" options={{ presentation: 'modal' }} />
              <Stack.Screen name="game/[id]/time" options={{ presentation: 'modal' }} />
              <Stack.Screen name="game/[id]/place/[place]" />
              <Stack.Screen name="game/[id]/map" />
              <Stack.Screen name="game/[id]/map-text" options={{ presentation: 'modal' }} />
              <Stack.Screen name="game/[id]/map-form" options={{ presentation: 'modal' }} />
              <Stack.Screen name="game/[id]/map-convert" options={{ presentation: 'modal' }} />
              {/* The whole screen, because a sheet would come down while a box is dragged. */}
              <Stack.Screen name="game/[id]/from-picture" options={{ presentation: 'fullScreenModal' }} />
              <Stack.Screen name="game/[id]/pin" options={{ presentation: 'modal' }} />
              <Stack.Screen name="game/[id]/board" />
              <Stack.Screen name="game/[id]/connections" />
              <Stack.Screen name="game/[id]/connection" options={{ presentation: 'modal' }} />
              <Stack.Screen name="game/[id]/event-form" options={{ presentation: 'modal' }} />
              <Stack.Screen name="game/[id]/achievement-form" options={{ presentation: 'modal' }} />
              <Stack.Screen name="game/[id]/place-form" options={{ presentation: 'modal' }} />
              <Stack.Screen name="game/[id]/person/[person]" />
              <Stack.Screen name="game/[id]/tabs" />
              <Stack.Screen name="game/[id]/person-form" options={{ presentation: 'modal' }} />
              <Stack.Screen name="game/[id]/link" options={{ presentation: 'modal' }} />
              {/* Only from the edge, because a finger turns the pages there. */}
              <Stack.Screen
                name="game/[id]/guide"
                options={({ route }) => ({
                  fullScreenGestureEnabled: false,
                  // The booklet in the case already grew to the whole page.
                  ...((route.params as { from?: string } | undefined)?.from === 'box' && {
                    animation: 'fade',
                    animationDuration: 160,
                  }),
                })}
              />
              <Stack.Screen name="game/[id]/guide-notes" options={{ presentation: 'modal' }} />
              <Stack.Screen name="game/[id]/photo" options={{ presentation: 'modal' }} />
              <Stack.Screen name="game/[id]/hide" options={{ presentation: 'modal' }} />
              <Stack.Screen name="game/[id]/web-search" options={{ presentation: 'modal' }} />
              <Stack.Screen name="game/[id]/copy" options={{ presentation: 'modal' }} />
              <Stack.Screen name="game/[id]/runs" />
              <Stack.Screen name="game/[id]/share" />
              <Stack.Screen name="game/[id]/script-new" options={{ presentation: 'modal' }} />
              <Stack.Screen name="game/[id]/script-part" options={{ presentation: 'modal' }} />
              <Stack.Screen name="game/[id]/script-add" options={{ presentation: 'modal' }} />
              <Stack.Screen name="game/[id]/script-share" />
              <Stack.Screen name="game/[id]/run-form" options={{ presentation: 'modal' }} />
              {/* The same journal from another side, so it turns up in place. A swipe shows its folders there. */}
              <Stack.Screen
                name="notepad"
                options={({ route }) => ({
                  // With a text box from the app, the words are there already and so are the keys.
                  animation: (route.params as { box?: string } | undefined)?.box ? 'none' : 'fade',
                  gestureEnabled: false,
                })}
              />
              <Stack.Screen name="unfiled" />
              <Stack.Screen name="unfiled-form" options={{ presentation: 'modal' }} />
              <Stack.Screen name="search" />
              <Stack.Screen name="memo" options={{ presentation: 'modal' }} />
              <Stack.Screen name="shared" options={{ presentation: 'modal' }} />
              <Stack.Screen name="voice-memos" />
              <Stack.Screen name="collections" />
              <Stack.Screen name="collection" options={{ presentation: 'modal' }} />
              <Stack.Screen name="up-next" />
              <Stack.Screen name="to-dos" />
              <Stack.Screen name="deleted" />
              <Stack.Screen name="photos" />
              <Stack.Screen name="backup" />
              <Stack.Screen name="move" />
              <Stack.Screen name="try-out" />
              <Stack.Screen name="siri" />
              <Stack.Screen name="obsidian" />
              <Stack.Screen name="spreadsheet" />
              <Stack.Screen name="sync" />
              <Stack.Screen name="look" />
              <Stack.Screen name="timer" />
              <Stack.Screen name="album" />
              <Stack.Screen name="scripts" />
              <Stack.Screen name="lock" />
              <Stack.Screen name="about" />
              <Stack.Screen name="keys" />
              <Stack.Screen name="colors" />
              <Stack.Screen name="game-page" />
              <Stack.Screen name="shelves" />
              <Stack.Screen name="credits" />
              <Stack.Screen name="numbers" />
              <Stack.Screen name="year" />
              <Stack.Screen name="year-add" options={{ presentation: 'modal' }} />
              <Stack.Screen name="pick" />
              <Stack.Screen name="privacy" />
              <Stack.Screen name="report" />
              <Stack.Screen name="player-look" options={{ presentation: 'modal' }} />
              <Stack.Screen name="add-game" options={{ presentation: 'modal' }} />
            </Stack>
            <ShareOpener />
            <SiriOpener />
            {canSync && <SyncNews />}
            <PlayWatcher />
            <MouseAndKeyboard />
            <TourCard at="top" />
          </UndoProvider>
        </ShownSessionProvider>
      </ThemeProvider>
    </ThemeContext>
  );
}

/**
 * Everything is inside this. Each provider around the pages hands something to all of them: the journal
 * comes first, because what is inside it can then read the journal.
 */
export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    DepartureMono_400Regular,
    FusionPixel12_Regular,
    IBMPlexMono_400Regular,
    IBMPlexMono_400Regular_Italic,
    IBMPlexMono_600SemiBold,
    SlantPixel12_Regular,
  });
  // The splash screen covers this. If a font fails, the system font takes over.
  if (!fontsLoaded && !fontError) return null;

  return (
    <JournalProvider renderError={renderOpenError} onSettled={hideSplash}>
      <ClockStripProvider>
        <TourProvider>
          <Navigation />
        </TourProvider>
      </ClockStripProvider>
    </JournalProvider>
  );
}
