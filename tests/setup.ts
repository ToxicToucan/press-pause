// The sound player needs the phone. Tests that listen to it bring their own.
jest.mock('expo-audio', () => ({ createAudioPlayer: jest.fn(), setAudioModeAsync: jest.fn() }));

// React Native's stand-in for a phone has letters twice the usual size.
const { Dimensions } = jest.requireActual<typeof import('react-native')>('react-native');
const { width, height } = Dimensions.get('window');
Dimensions.set({ window: { width, height, scale: 2, fontScale: 1 } });
