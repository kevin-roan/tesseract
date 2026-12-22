import { useMemo } from "react";
import { View } from "react-native";
import type { EdgeInsets } from "react-native-safe-area-context";

import type { HeaderAction } from "@/components/ui/header";
import IconButton from "@/components/ui/icon-button";
import Pressable from "@/components/ui/pressable";
import SegmentedControl from "@/components/ui/segmented-control";
import Spinner from "@/components/ui/spinner";
import Text from "@/components/ui/text";
import { useAppTheme } from "@/hooks/use-app-theme";
import { HitSlop, MaxFontSizeMultiplier } from "@/theme";

import type { DesktopAccess } from "../../types";
import { DESKTOP_VIEW_COPY } from "../../utils/content";
import { controlSegments } from "../../utils/segments";
import type { ControlToggle } from "../../utils/view";
import createStyles from "./styles";

export type DesktopToolbarProps = {
  control: ControlToggle;
  onControl: (access: DesktopAccess) => void;
  /** One line under the controls: why control is off, a pending approval, or the stream's stats. */
  note: string | null;
  onRetry: (() => void) | null;
  actions: readonly HeaderAction[];
  safeArea: EdgeInsets;
};

const DesktopToolbar = ({ control, onControl, note, onRetry, actions, safeArea }: DesktopToolbarProps) => {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme, safeArea), [theme, safeArea]);
  return (
    <View style={styles.bar} testID="desktop-toolbar">
      <View style={styles.row}>
        <View style={styles.toggle}>
          <SegmentedControl
            segments={controlSegments(control)}
            value={control.value}
            onChange={onControl}
            accessibilityLabel={DESKTOP_VIEW_COPY.mode}
            testID="desktop-control"
          />
        </View>
        {actions.map(({ id, ...action }) => (
          <IconButton key={id} {...action} testID={`desktop-${id}`} />
        ))}
      </View>
      {note || onRetry ? (
        <View style={styles.row} accessibilityLiveRegion={control.pending ? "polite" : "none"}>
          {control.pending ? <Spinner /> : null}
          {note ? (
            <Text variant="caption" color="textSecondary" numberOfLines={2} tabular maxFontSizeMultiplier={MaxFontSizeMultiplier.chrome} style={styles.note} testID="desktop-note">
              {note}
            </Text>
          ) : null}
          {onRetry ? (
            <Pressable accessibilityRole="button" accessibilityLabel={DESKTOP_VIEW_COPY.retry} hitSlop={HitSlop.lg} haptic="tap" onPress={onRetry} testID="desktop-retry">
              <Text variant="label" color="accentStrong">
                {DESKTOP_VIEW_COPY.retry}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
};

export default DesktopToolbar;
