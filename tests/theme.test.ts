import {
  builtInCovers,
  coverArt,
  coverFor,
  defaultCover,
} from "@/components/cover-art";
import { genreScenes, scenes, type SceneName } from "@/components/cover-scenes";
import { describeDay } from "@/domain/dates";
import { glanceColors } from "@/domain/glance";
import { pixelText, resolveTheme, themes, toThemeChoice } from "@/theme";
import { difference } from "@/theme/cover-colors";
import { besideFor, layoutFor, type Layout } from "@/theme/layout";
import { rowGap, shelfFor } from "@/theme/shelf";
import { toneFor } from "@/theme/tone";

describe("pictures", () => {
  const owner = (id: string, cover: string | null = null) => ({
    id,
    genre: null,
    cover,
  });

  it("stay the same for a game and rarely repeat", () => {
    const pictures = () =>
      Array.from({ length: 60 }, (_, n) =>
        JSON.stringify(coverFor(owner(`game-${n}`))),
      );
    expect(pictures()).toEqual(pictures());
    expect(new Set(pictures()).size).toBeGreaterThan(20);
  });

  it("offer every scene once, the ones for the genre first", () => {
    const offered = builtInCovers("horror").map(
      (cover) => coverFor(owner("a", cover)).scene,
    );
    expect([...offered].sort()).toEqual(Object.keys(scenes).sort());
    expect(genreScenes.horror).toContain(offered[0]);
    const { scene } = coverFor(owner("a"));
    expect(
      coverFor(owner("a", defaultCover(owner("a", "photo:p")))).scene,
    ).toBe(scene);
  });

  it("fall back to an automatic one when a saved one is unknown", () => {
    expect(coverFor(owner("a", "castle.gold"))).toEqual(coverFor(owner("a")));
  });

  it("have more than one shade", () => {
    for (const scene of Object.keys(scenes) as SceneName[]) {
      expect(coverArt(scene).layers.length).toBeGreaterThan(1);
    }
  });
});

it("counts calendar days, not hours", () => {
  const now = new Date(2026, 11, 22, 0, 30);
  const at = (day: number, hour: number) =>
    new Date(2026, 11, day, hour).toISOString();
  expect(describeDay(at(22, 0), now)).toBe("Today");
  expect(describeDay(at(21, 23), now)).toBe("Yesterday");
  expect(describeDay(at(1, 12), now)).toBe("3 weeks ago");
});

describe("layout", () => {
  const none = { left: 0, right: 0 };
  const strip = { left: 0, right: 84 };
  const notches = { left: 59, right: 59 };
  it.each<
    [string, number, number, typeof none, "right" | null, Partial<Layout>]
  >([
    [
      "iPhone upright",
      393,
      852,
      none,
      null,
      { rail: null, twoPane: false, columns: 2 },
    ],
    [
      "iPhone sideways",
      852,
      393,
      notches,
      null,
      { rail: "left", twoPane: true, columns: 3 },
    ],
    [
      "iPhone Duo closed",
      466,
      678,
      strip,
      "right",
      { rail: "right", twoPane: false, columns: 2 },
    ],
    [
      "iPhone Duo open, upright",
      669,
      951,
      none,
      null,
      { rail: null, twoPane: true, columns: 3 },
    ],
    [
      "iPad-sized window",
      951,
      669,
      none,
      null,
      { rail: "left", twoPane: true, columns: 4 },
    ],
    [
      "iPhone Duo open, sideways",
      951,
      669,
      strip,
      "right",
      { rail: "right", twoPane: true, columns: 4 },
    ],
  ])("%s", (_, width, height, insets, clockStrip, expected) => {
    expect(layoutFor({ width, height }, insets, clockStrip)).toMatchObject(
      expected,
    );
  });

  it("puts the library beside a game only where both fit, across from the clock", () => {
    expect(besideFor({ width: 951, height: 669 }, strip, "right")).toEqual({
      side: "left",
      width: 240,
    });
    expect(
      besideFor({ width: 951, height: 669 }, { left: 84, right: 0 }, "left"),
    ).toEqual({
      side: "right",
      width: 240,
    });
    expect(besideFor({ width: 669, height: 951 }, none, null)).toBeNull();
    expect(besideFor({ width: 466, height: 678 }, strip, "right")).toBeNull();
    expect(besideFor({ width: 956, height: 440 }, notches, null)).toBeNull();
  });
});

describe("library covers", () => {
  // Content width and the height left under the heading.
  const closed = { width: 342, height: 540, columns: 2 };
  const sideways = { width: 827, height: 530, columns: 4 };
  const shelf = (room: typeof closed, count: number, fontScale = 1) =>
    shelfFor({
      ...room,
      titles: Array(count).fill("Lantern Hollow"),
      fontScale,
      text: pixelText,
    });
  const pageHeight = (room: typeof closed, count: number, fontScale = 1) => {
    const { columns, coverWidth, compact, titleLines } = shelf(
      room,
      count,
      fontScale,
    );
    const caption = 8 + fontScale * (20 * (compact ? 1 : titleLines) + 20);
    return (
      Math.ceil(count / columns) * ((coverWidth * 75) / 56 + caption + rowGap) -
      rowGap
    );
  };

  it.each([1, 2, 4, 6, 9])("fits %i games on a closed iPhone Duo", (count) => {
    expect(pageHeight(closed, count)).toBeLessThanOrEqual(closed.height);
  });

  it.each([4, 8, 14])("fits %i games on an open one held sideways", (count) => {
    expect(pageHeight(sideways, count)).toBeLessThanOrEqual(sideways.height);
  });

  it("fits a few games with larger text", () => {
    expect(pageHeight(closed, 4, 1.5)).toBeLessThanOrEqual(closed.height);
  });

  it("stops shrinking and scrolls when there are too many", () => {
    const many = shelf(closed, 60);
    expect(many.coverWidth).toBeGreaterThanOrEqual(88);
    expect(shelf(closed, 200)).toEqual(many);
  });
});

it("follows the phone until a theme is picked", () => {
  expect(resolveTheme(toThemeChoice(null), false)).toBe(themes.beige);
  expect(resolveTheme(toThemeChoice(null), true)).toBe(themes.midnight);
  expect(resolveTheme(toThemeChoice("brown"), false)).toBe(themes.brown);
  expect(toThemeChoice("removed-theme")).toBe("auto");
});

describe.each(Object.values(themes))("$name is readable", (theme) => {
  const { name, colors, titleBar, bevel } = theme;
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((at) => {
      const value = parseInt(hex.slice(at, at + 2), 16) / 255;
      return value <= 0.04045
        ? value / 12.92
        : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: string, b: string) => {
    const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
    return (light + 0.05) / (dark + 0.05);
  };

  it("main title on its bar", () => {
    const bar = titleBar === "solid" ? colors.mainStripe : colors.surface;
    expect(contrast(colors.mainTitle, bar)).toBeGreaterThanOrEqual(4.5);
  });

  it("the game’s name on the widget", () => {
    const { title, surface } = glanceColors(theme, "light");
    expect(contrast(title, surface)).toBeGreaterThanOrEqual(4.5);
  });

  it("the icon tags, and tells them apart", () => {
    const tags = Object.entries(theme.status);
    for (const [, { fill, ink }] of tags)
      expect(contrast(ink, fill)).toBeGreaterThanOrEqual(4);
    // These two have one color, so there only the shapes differ.
    if (theme === themes.onebit || theme === themes.phosphor) return;
    const near = tags.flatMap(([one, { fill }], at) =>
      tags
        .slice(at + 1)
        .filter(([, other]) => difference(fill, other.fill) < 0.07)
        .map(([other]) => `${one} and ${other}`),
    );
    expect(near).toEqual([]);
  });

  it("links and errors, in a window and on the desktop", () => {
    for (const tone of ["link", "danger", "text", "textMuted"] as const) {
      const inWindow = colors[toneFor(tone, { inside: true, bevel })];
      const onDesktop = colors[toneFor(tone, { inside: false, bevel })];
      expect(contrast(inWindow, colors.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(onDesktop, colors.background)).toBeGreaterThanOrEqual(
        4.5,
      );
    }
  });

  it.each([
    ["text", "surface"],
    ["textMuted", "surface"],
    ["text", "box"],
    ["textMuted", "box"],
    ["onBackground", "background"],
    ["onBackgroundMuted", "background"],
    ["link", "background"],
    ["onHeader", "header"],
    ["onTabBar", "tabBar"],
    ["onSurfaceRaised", "surfaceRaised"],
    ["onAccent", "accent"],
    ["danger", "surface"],
    ["onUnresolved", "unresolved"],
    ["onSelected", "selected"],
  ] as const)("%s on %s", (front, back) => {
    // 4.5 is the WCAG AA minimum for normal text. Muted text is drawn in thin pixel letters and needs
    // more. White on this one's teal is 4.77, the most it can reach.
    const least =
      front.endsWith("Muted") &&
      !(name === themes.ninetyeight.name && back === "background");
    expect(contrast(colors[front], colors[back])).toBeGreaterThanOrEqual(
      least ? 5.5 : 4.5,
    );
  });
});
