import type { CoverScene } from '@/components/cover-art';

type TextSize = { fontSize: number; lineHeight: number };

/**
 * Everything a look can change. Screens read these names and never hard-code a
 * color or font, so a new look is one more object of this type.
 */
export type Theme = {
  /** Whether the background is dark. Sets the status bar and keyboard. */
  dark: boolean;
  colors: {
    background: string;
    surface: string;
    /** Quiet buttons. */
    surfaceRaised: string;
    /** Window titles. */
    header: string;
    tabBar: string;
    line: string;
    text: string;
    textMuted: string;
    accent: string;
    onAccent: string;
    /** The bookmark logo. */
    mark: string;
    /** Tappable text without a button around it. */
    link: string;
    done: string;
    unresolved: string;
    danger: string;
    selectedTab: string;
    onSelectedTab: string;
  };
  /** Each weight is its own font file, so never combine these with fontWeight. */
  fonts: {
    /** Titles, buttons and tabs. */
    title: string;
    regular: string;
    bold: string;
  };
  type: { screenTitle: TextSize; cardTitle: TextSize; label: TextSize; control: TextSize };
  radius: number;
  borderWidth: number;
  /** Border around buttons and covers. */
  controlBorderWidth: number;
  /** How a panel shows its label. Add a value here and draw it in Panel. */
  panelStyle: 'label-in-border' | 'window';
  /** Four colors per scene: shade, middle, light, silhouette. */
  covers: Record<CoverScene, readonly [string, string, string, string]>;
};

export const space = { xs: 4, sm: 8, md: 14, lg: 20, xl: 32 } as const;
