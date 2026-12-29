// The sound player needs the phone. Tests that listen to it bring their own.
jest.mock('expo-audio', () => ({ createAudioPlayer: jest.fn(), setAudioModeAsync: jest.fn() }));

// React Native's stand-in for a phone has letters twice the usual size.
const { Dimensions, Easing } = jest.requireActual<typeof import('react-native')>('react-native');
const { width, height } = Dimensions.get('window');
Dimensions.set({ window: { width, height, scale: 2, fontScale: 1 } });

// Websites need the phone. A test finds this by its name and answers for it with `onMessage`.
jest.mock('react-native-webview', () => {
  const { createElement, useImperativeHandle } = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    WebView: function Website({ ref, ...props }: { ref?: never }) {
      // Nothing runs on it, so a test answers for the page.
      useImperativeHandle(ref, () => ({ injectJavaScript: () => undefined }));
      return createElement(View, { testID: 'website', ...props });
    },
  };
});

// React Native reads this curve at the first movement that needs it. When that comes just as a test
// file ends, the file can't be read anymore and the whole run fails. So it is read here.
Easing.ease(0.5);
