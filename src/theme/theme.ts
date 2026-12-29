/** What a theme is made of. palettes.ts fills it in. */

import type { CoverPalette } from '@/components/pictures/cover-art';
import type { PlayState } from '@/domain/games/game';

import type { TextStyles } from './style';

/**
 * A palette changes colors and how edges are drawn. Every one uses the same
 * Desktop layout, fonts and sizes, which live in style.ts.
 */
export type Palette = {
  name: string;
  /** Sets the keyboard and system controls. */
  dark: boolean;
  /** Color of the phone's own clock and battery. */
  statusBar: 'light' | 'dark';
  /** The main window's title bar. */
  titleBar: 'striped' | 'solid';
  /** Raised edges in place of a line border and shadow. */
  bevel: { light: string; dark: string } | null;
  /** How a window's own buttons look. Left out for a plain outline. Raised edges draw them raised. */
  windowButtons?: 'solid' | 'typed';
  /** Fills the open tab of a dark theme, among tabs in `tabBar`. Left out for an outline. */
  openTab?: 'filled';
  /** Raised buttons: a border and a hard shadow. A pressed button drops onto it. Left out for flat ones. */
  keys?: { edge: string; shadow: string };
  /** Only a few colors, so the pixel player is drawn in the ones of its covers. `two` leaves only its lines. */
  inks?: 'few' | 'two';
  /** Thicker lines around windows and buttons, and a deeper shadow under windows. */
  heavy?: true;
  /** The shelves on Home stay in one color, because a tint doesn't belong to its few colors or gray walls. */
  plainShelves?: true;
  colors: {
    background: string;
    /** Inside a window. */
    surface: string;
    /** Window title bars. */
    header: string;
    tabBar: string;
    /** Quiet buttons. */
    surfaceRaised: string;
    /** Buttons, menus and checkboxes. */
    line: string;
    /** Ordinary windows, lines inside them and closed tabs. */
    panelLine: string;
    shadow: string;
    /** Border, title stripes and title of the main window. */
    mainLine: string;
    mainStripe: string;
    mainTitle: string;
    /** Text inside a window. */
    text: string;
    textMuted: string;
    onBackground: string;
    onBackgroundMuted: string;
    onHeader: string;
    onTabBar: string;
    onSurfaceRaised: string;
    accent: string;
    onAccent: string;
    /** The bookmark logo. */
    mark: string;
    done: string;
    unresolved: string;
    onUnresolved: string;
    /** The current tab. */
    selected: string;
    onSelected: string;
    /** Checkboxes and text fields. */
    box: string;
    boxLine: string;
    /** Tappable text on the background, without a button around it. */
    link: string;
    /** Error text. Only readable inside a window. */
    danger: string;
  };
  /** The icon tag for each play state and for two lists, and the glow of a state. Haven't started has none. */
  status: Record<Exclude<PlayState, 'notStarted'> | 'favorite' | 'upNext', { fill: string; ink: string }>;
  /** Four colors per scene: shade, middle, light, silhouette. */
  covers: Record<CoverPalette, readonly [string, string, string, string]>;
};

/** What screens draw with: the colors in use and the fonts the player reads best. */
export type Theme = Palette & TextStyles;
