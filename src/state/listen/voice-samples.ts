/** Plays a short recording of a voice, before it is downloaded. */

import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

import type { SpeakerId } from '@/domain/listen/voice-packs';

/** Short recordings of made-up words, so a voice can be heard before it is downloaded. */
const samples: Partial<Record<SpeakerId, number>> = {
  bryony: require('@/assets/voices/samples/phonon-bryony.m4a'),
  easton: require('@/assets/voices/samples/phonon-easton.m4a'),
  edwin: require('@/assets/voices/samples/phonon-edwin.m4a'),
  hugh: require('@/assets/voices/samples/phonon-hugh.m4a'),
  imogen: require('@/assets/voices/samples/phonon-imogen.m4a'),
  maeve: require('@/assets/voices/samples/phonon-maeve.m4a'),
  spencer: require('@/assets/voices/samples/phonon-spencer.m4a'),
  zoey: require('@/assets/voices/samples/phonon-zoey.m4a'),
  emma: require('@/assets/voices/samples/kokoro-emma.m4a'),
  fable: require('@/assets/voices/samples/kokoro-fable.m4a'),
  george: require('@/assets/voices/samples/kokoro-george.m4a'),
  heart: require('@/assets/voices/samples/kokoro-heart.m4a'),
  isabella: require('@/assets/voices/samples/kokoro-isabella.m4a'),
  michael: require('@/assets/voices/samples/kokoro-michael.m4a'),
  bill: require('@/assets/voices/samples/pocket-bill.m4a'),
  caro: require('@/assets/voices/samples/pocket-caro.m4a'),
  charles: require('@/assets/voices/samples/pocket-charles.m4a'),
  eve: require('@/assets/voices/samples/pocket-eve.m4a'),
  paul: require('@/assets/voices/samples/pocket-paul.m4a'),
  peter: require('@/assets/voices/samples/pocket-peter.m4a'),
  vera: require('@/assets/voices/samples/pocket-vera.m4a'),
  arthur: require('@/assets/voices/samples/pokka-arthur.m4a'),
  clara: require('@/assets/voices/samples/pokka-clara.m4a'),
  dean: require('@/assets/voices/samples/pokka-dean.m4a'),
  grace: require('@/assets/voices/samples/pokka-grace.m4a'),
  june: require('@/assets/voices/samples/pokka-june.m4a'),
  narrator: require('@/assets/voices/samples/pokka-narrator.m4a'),
  oliver: require('@/assets/voices/samples/pokka-oliver.m4a'),
  reaper: require('@/assets/voices/samples/pokka-reaper.m4a'),
  stuart: require('@/assets/voices/samples/pokka-stuart.m4a'),
  walter: require('@/assets/voices/samples/pokka-walter.m4a'),
};

let playing: AudioPlayer | null = null;
/** Changes with every start and stop, so a tap that was overtaken stays quiet. */
let turn = 0;

/** Stops the example that plays. Raising `turn` also stops one that is only just starting. */
export function stopSample(): void {
  turn += 1;
  playing?.pause();
  playing?.remove();
  playing = null;
}

/** Plays the example of a voice, also when the phone is set to silent, since the player asked for it. */
export async function playSample(id: SpeakerId): Promise<void> {
  stopSample();
  const mine = turn;
  const sample = samples[id];
  if (sample === undefined) throw new Error('This voice has no sample.');
  await setAudioModeAsync({
    playsInSilentMode: true,
    interruptionMode: 'doNotMix',
  });
  if (mine !== turn) return;
  playing = createAudioPlayer(sample);
  playing.play();
}
