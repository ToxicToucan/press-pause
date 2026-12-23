// The sound player needs the phone. Tests that listen to it bring their own.
jest.mock('expo-audio', () => ({ createAudioPlayer: jest.fn(), setAudioModeAsync: jest.fn() }));
