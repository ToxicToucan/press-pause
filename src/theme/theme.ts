import type { CoverScene } from '@/components/cover-art';

/**
 * A theme changes colors and nothing else. Every theme uses the same Desktop
 * layout, fonts and shapes, which live in style.ts.
 */
export type Theme = {
  name: string;
  /** Sets the status bar and keyboard. */
  dark: boolean;
  colors: {
    background: string;
    /** Inside a window. */
    surface: string;
    /** Window title bars. */
    header: string;
    tabBar: string;
    /** Quiet buttons. */
    surfaceRaised: string;
    line: string;
    shadow: string;
    /** Border, title stripes and title of the main window. */
    mainLine: string;
    mainStripe: string;
    mainTitle: string;
    text: string;
    textMuted: string;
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
    /** Tappable text without a button around it. */
    link: string;
    danger: string;
  };
  /** Four colors per scene: shade, middle, light, silhouette. */
  covers: Record<CoverScene, readonly [string, string, string, string]>;
};
