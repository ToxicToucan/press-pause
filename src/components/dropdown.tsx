import { useRef, useState, type ComponentRef, type ReactNode } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";

import { buzz } from "@/state/feel";
import {
  borderWidth,
  edges,
  keyDepth,
  keyDown,
  keyUp,
  space,
  useStyles,
  useTheme,
  type Theme,
} from "@/theme";

import { AppText, InsideWindow } from "./app-text";

type Option<T extends string> = { id: T; label: string; count?: number };

type Props<T extends string> = {
  label: string;
  options: readonly Option<T>[];
  value: T;
  onChange: (value: T) => void;
  /** A small mark before a name in the list. */
  markFor?: (id: T) => ReactNode;
};

type Place = {
  left: number;
  top: number;
  width: number;
  windowWidth: number;
  windowHeight: number;
};

/** A button that shows the current choice and opens the others under it. */
export function Dropdown<T extends string>({
  label,
  options,
  value,
  onChange,
  markFor,
}: Props<T>) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const button = useRef<ComponentRef<typeof View>>(null);
  const [place, setPlace] = useState<Place | null>(null);
  const current = options.find(({ id }) => id === value);

  // Folding the phone moves the button, so the list closes instead of floating somewhere else.
  const open =
    place?.windowWidth === window.width && place.windowHeight === window.height;
  const close = () => setPlace(null);
  const show = () =>
    button.current?.measureInWindow((x, y, width, height) =>
      setPlace({
        left: x,
        top: y + height,
        width,
        windowWidth: window.width,
        windowHeight: window.height,
      }),
    );

  const listWidth = place
    ? Math.min(Math.max(place.width, 200), window.width - space.sm * 2)
    : 0;
  const most = window.width - insets.right - space.sm - listWidth;
  return (
    <>
      <Pressable
        ref={button}
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${current?.label ?? ""}`}
        accessibilityHint="Opens a list to pick from"
        accessibilityState={{ expanded: open }}
        onPress={show}
        style={({ pressed }) => [
          styles.button,
          open && styles.selected,
          pressed && [styles.pressed, styles.down],
        ]}
      >
        <AppText
          variant="small"
          tone={open ? "onSelected" : "onSurfaceRaised"}
          numberOfLines={1}
        >
          {`${label}:`}
        </AppText>
        <AppText
          variant="small"
          bold
          tone={open ? "onSelected" : "onSurfaceRaised"}
          numberOfLines={1}
          style={styles.value}
        >
          {current?.label}
        </AppText>
        <Svg width={14} height={8} viewBox="0 0 7 4">
          <Path
            d="M0 0h7v1H6v1H5v1H4v1H3V3H2V2H1V1H0z"
            fill={open ? colors.onSelected : colors.onSurfaceRaised}
          />
        </Svg>
      </Pressable>
      {place && open && (
        <Modal
          transparent
          animationType="none"
          onRequestClose={close}
          supportedOrientations={[
            "portrait",
            "portrait-upside-down",
            "landscape-left",
            "landscape-right",
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close the list"
            onPress={close}
            style={StyleSheet.absoluteFill}
          />
          <InsideWindow value={true}>
            <View
              accessibilityViewIsModal
              onAccessibilityEscape={close}
              style={[
                styles.list,
                {
                  left: Math.max(space.sm, Math.min(place.left, most)),
                  top: place.top,
                  width: listWidth,
                  maxHeight:
                    window.height - insets.bottom - space.sm - place.top,
                },
              ]}
            >
              <ScrollView accessibilityRole="radiogroup" bounces={false}>
                {options.map(({ id, label: name, count }) => {
                  const selected = id === value;
                  return (
                    <Pressable
                      key={id}
                      accessibilityRole="radio"
                      accessibilityLabel={
                        count === undefined
                          ? name
                          : `${name}, ${count === 1 ? "1 game" : `${count} games`}`
                      }
                      accessibilityState={{ checked: selected }}
                      aria-checked={selected}
                      onPress={() => {
                        close();
                        if (selected) return;
                        buzz("pick");
                        onChange(id);
                      }}
                      style={({ pressed }) => [
                        styles.option,
                        selected && styles.selected,
                        pressed && styles.pressed,
                      ]}
                    >
                      {markFor?.(id)}
                      <AppText
                        tone={selected ? "onSelected" : "text"}
                        style={styles.name}
                      >
                        {name}
                      </AppText>
                      {count !== undefined && (
                        <AppText
                          variant="small"
                          tone={selected ? "onSelected" : "textMuted"}
                        >
                          {count}
                        </AppText>
                      )}
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          </InsideWindow>
        </Modal>
      )}
    </>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    button: {
      flexGrow: 1,
      // The longer choice gets more of the row.
      flexBasis: "auto",
      flexShrink: 1,
      minHeight: 44,
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingHorizontal: 10,
      borderWidth,
      ...keyUp(theme, keyDepth),
      backgroundColor: theme.colors.surfaceRaised,
    },
    down: keyDown(theme, keyDepth),
    value: { flexGrow: 1, flexShrink: 1 },
    selected: { backgroundColor: theme.colors.selected },
    pressed: {
      opacity: 0.8,
      transform: [{ translateX: 1 }, { translateY: 1 }],
    },
    list: {
      position: "absolute",
      borderWidth,
      ...edges(theme, "raised", theme.colors.mainLine),
      backgroundColor: theme.colors.surface,
    },
    option: {
      minHeight: 44,
      flexDirection: "row",
      alignItems: "center",
      gap: space.sm,
      paddingHorizontal: space.md,
      paddingVertical: space.xs,
    },
    name: { flex: 1 },
  });
