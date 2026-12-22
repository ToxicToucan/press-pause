import { DarkTheme, SplashScreen, Stack, ThemeProvider, type ErrorBoundaryProps } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { ErrorScreen } from '@/components/error-screen';
import { NewerJournalError } from '@/domain/errors';
import { JournalProvider } from '@/state/journal-provider';
import { colors } from '@/theme';

void SplashScreen.preventAutoHideAsync();

const hideSplash = () => {
  void SplashScreen.hideAsync();
};

const navigationTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: colors.background,
    card: colors.background,
    border: colors.line,
    text: colors.text,
    primary: colors.accent,
  },
};

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <ErrorScreen
      title="Something went wrong"
      message="This screen stopped working. Everything you already saved is still on this phone."
      detail={error.message}
      onRetry={() => void retry()}
    />
  );
}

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
      message="Nothing has been deleted. Check that your phone has free space, then try again."
      detail={error.message}
      onRetry={retry}
    />
  );
}

export default function RootLayout() {
  return (
    <ThemeProvider value={navigationTheme}>
      <StatusBar style="light" />
      <JournalProvider renderError={renderOpenError} onSettled={hideSplash}>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="game/[id]" />
          <Stack.Screen name="add-game" options={{ presentation: 'modal' }} />
        </Stack>
      </JournalProvider>
    </ThemeProvider>
  );
}
