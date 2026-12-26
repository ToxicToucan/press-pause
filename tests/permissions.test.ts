import app from '../app.json';

/**
 * iOS closes an app that listens without saying why. Several packages set this one text, and any
 * of them can take it away again, whatever their order. Build 40 lost it that way.
 */
it('gives the same reason for the microphone in every package that can set it', () => {
  const texts = app.expo.plugins.flatMap((plugin) =>
    Array.isArray(plugin) && typeof plugin[1] === 'object' && 'microphonePermission' in plugin[1]
      ? [plugin[1].microphonePermission]
      : [],
  );
  expect(texts).toHaveLength(3);
  expect(new Set(texts).size).toBe(1);
  expect(texts[0]).toMatch(/^Lets you talk instead of typing/);
});

/** iOS shows it when the Photos album is turned on. Choosing a picture asks nothing. */
it('gives the same reason for Photos in both packages that set it', () => {
  const texts = app.expo.plugins.flatMap((plugin) =>
    Array.isArray(plugin) && typeof plugin[1] === 'object' && 'photosPermission' in plugin[1]
      ? [plugin[1].photosPermission]
      : [],
  );
  expect(texts).toHaveLength(2);
  expect(new Set(texts).size).toBe(1);
  expect(texts[0]).toMatch(/if you turn that on/);
});
