import app from '../app.json';

/** iOS closes an app that listens without saying why, and several packages set this one text. */
it('gives the reason for the microphone in every package that sets it last', () => {
  const texts = app.expo.plugins.flatMap((plugin) =>
    Array.isArray(plugin) && /^expo-(audio|speech-recognition)$/.test(String(plugin[0]))
      ? [(plugin[1] as { microphonePermission?: unknown }).microphonePermission]
      : [],
  );
  expect(texts).toHaveLength(2);
  expect(texts[0]).toMatch(/^Lets you talk instead of typing/);
  expect(texts[1]).toBe(texts[0]);
});
