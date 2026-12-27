import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { space, useStyles, type Theme } from "@/theme";
import { useClockHeight, useLayout, useScreenInsets } from "@/theme/layout";

import { StripBack } from "../strip-back";
import { TabBox, tabGap, useTabLine } from "../tab-box";
import type { PageControls } from "./frame";

type Props = {
  foldersAreOn: boolean;
  onFolders: () => void;
  listen: PageControls["listen"];
  onNote: () => void;
  /** One step back. Only the strip has a button for it. */
  onBack: () => void;
};

/** Folders, Listen and Note: where the main tabs are in the app, along the bottom or under the clock. */
export function Bars({
  foldersAreOn,
  onFolders,
  listen,
  onNote,
  onBack,
}: Props) {
  const styles = useStyles(makeStyles);
  const { rail, inClockStrip } = useLayout();
  const insets = useScreenInsets();
  const clockHeight = useClockHeight();
  const edge = !inClockStrip ? "top" : rail === "left" ? "right" : "left";
  const line = useTabLine(edge);
  const between = [line, inClockStrip ? { height: tabGap } : { width: tabGap }];
  const place = (isOn: boolean, button: ReactNode) => (
    <View style={[!inClockStrip && styles.share, !isOn && line]}>{button}</View>
  );
  const shared = { edge, fixed: inClockStrip, isButton: true } as const;
  const isReading = listen?.state === "playing";
  const reads = isReading
    ? "Pause"
    : listen?.state === "paused"
      ? "Go on"
      : "Listen";
  const buttons = (
    <>
      {place(
        foldersAreOn,
        <TabBox
          {...shared}
          icon="folder"
          label="Folders"
          accessibilityLabel={
            foldersAreOn ? "Hide the folders" : "Show the folders"
          }
          selected={foldersAreOn}
          onPress={onFolders}
        />,
      )}
      <View style={between} />
      {place(
        false,
        <TabBox
          {...shared}
          icon={isReading ? "pause" : "play"}
          label={reads}
          accessibilityLabel={
            reads === "Listen" ? "Listen to this page" : reads
          }
          selected={false}
          disabled={!listen}
          onPress={listen?.press}
        />,
      )}
      <View style={between} />
      {place(
        false,
        <TabBox
          {...shared}
          icon="manage"
          label="Note"
          accessibilityLabel="New note"
          selected={false}
          onPress={onNote}
        />,
      )}
    </>
  );
  if (!inClockStrip) {
    return (
      <View
        style={[
          styles.bar,
          styles.row,
          { paddingBottom: Math.max(insets.bottom, space.sm) },
        ]}
      >
        <View style={between} />
        {buttons}
        <View style={between} />
      </View>
    );
  }
  const side = rail ?? "right";
  return (
    <View
      style={[
        styles.bar,
        styles.strip,
        { [side]: 0, width: insets[side], paddingTop: clockHeight },
      ]}
    >
      {buttons}
      <View style={[line, styles.fill]} />
      <StripBack onPress={onBack} />
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    bar: { backgroundColor: colors.background },
    row: { flexDirection: "row" },
    share: { flex: 1 },
    strip: { position: "absolute", top: 0, bottom: 0 },
    fill: { flex: 1 },
  });
