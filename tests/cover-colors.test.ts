import { themes } from '@/theme';
import { coverPalette, readCover } from '@/theme/cover-colors';

const linear = (value: number) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((at) => linear(parseInt(hex.slice(at, at + 2), 16) / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (one: string, other: string) => {
  const [low, high] = [luminance(one), luminance(other)].sort((a, b) => a - b);
  return (high + 0.05) / (low + 0.05);
};
const pixels = (...parts: [color: number[], count: number][]) =>
  parts.flatMap(([color, count]) => Array.from({ length: count }, () => [...color, 255]).flat());

describe('cover colors', () => {
  it('use the most common color, and the cover’s own opposite', () => {
    const { base, accent } = readCover(
      pixels([[20, 70, 140], 700], [[230, 130, 40], 200], [[20, 140, 150], 100]),
    );
    expect(base?.hue).toBeGreaterThan(230);
    expect(base?.hue).toBeLessThan(275);
    expect(accent?.hue).toBeGreaterThan(40);
    expect(accent?.hue).toBeLessThan(80);
  });

  it('make an opposite for a cover with one color', () => {
    const { base, accent } = readCover(pixels([[30, 120, 60], 1000]));
    expect(Math.round(Math.abs(base!.hue - accent!.hue))).toBe(180);
  });

  it('keep a gray cover gray and find its splash of color', () => {
    const { base, accent } = readCover(pixels([[120, 121, 122], 970], [[200, 30, 30], 30]));
    expect(base).toBeNull();
    expect(accent?.hue).toBeLessThan(45);
  });

  it('change nothing for a cover with no color at all', () => {
    const colors = readCover(pixels([[0, 0, 0], 500], [[255, 255, 255], 500]));
    expect(coverPalette(themes.midnight, colors)).toBe(themes.midnight);
  });

  it('stay readable with any cover in every theme', () => {
    const failures: string[] = [];
    for (const [id, theme] of Object.entries(themes)) {
      for (let hue = 0; hue < 360; hue += 15) {
        for (const chroma of [0.03, 0.1, 0.3]) {
          for (const turn of [60, 120, 180, 240]) {
            const cover = { base: { hue, chroma }, accent: { hue: (hue + turn) % 360, chroma } };
            const { colors, status } = coverPalette(theme, cover);
            const check = (name: string, front: string, back: string, least: number) => {
              if (contrast(front, back) < least) failures.push(`${id} ${hue} ${chroma} ${turn} ${name}`);
            };
            check('text', colors.text, colors.surface, 7);
            check('muted', colors.textMuted, colors.surface, 5.5);
            check('on background', colors.onBackground, colors.background, 7);
            check('muted on background', colors.onBackgroundMuted, colors.background, 5.5);
            check('header', colors.onHeader, colors.header, 7);
            check('button', colors.onAccent, colors.accent, 4.5);
            check('button edge', colors.accent, colors.background, 3);
            check('link', colors.link, colors.background, 4.5);
            check('line', colors.line, colors.surfaceRaised, 3);
            check('danger', colors.danger, colors.surface, 4.5);
            check('done', colors.done, colors.surface, 4.5);
            if (theme.titleBar === 'striped') check('title', colors.mainTitle, colors.surface, 4.5);
            else check('title', colors.mainTitle, colors.mainStripe, 4.5);
            if (theme.dark) {
              check('playing', status.playing.fill, colors.background, 3);
              check('on hold', status.onHold.fill, colors.background, 3);
            }
          }
        }
      }
    }
    expect(failures).toEqual([]);
  });
});
