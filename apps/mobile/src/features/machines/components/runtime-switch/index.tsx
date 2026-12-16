import { StyleSheet, View } from "react-native";
import { CubeIcon, DesktopIcon } from "phosphor-react-native";

import SegmentedControl, { type Segment } from "@/components/ui/segmented-control";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import type { Theme } from "@/theme";

import type { ProjectRuntime } from "../../hooks/use-project-runtime";
import { RUNTIME_MODE_COPY } from "../../utils/content";
import type { RuntimeMode } from "../../utils/runtime-mode";

const createStyles = ({ spacing }: Theme) => StyleSheet.create({ root: { gap: spacing.xs } });

export type RuntimeSwitchProps = { runtime: ProjectRuntime | null; testID?: string };

/** Sandbox / Host for a project on a computer that has both; a side without the project is disabled. */
const RuntimeSwitch = ({ runtime, testID = "runtime-switch" }: RuntimeSwitchProps) => {
  const { styles } = useThemeStyles(createStyles);
  if (!runtime) return null;
  const segments: Segment<RuntimeMode>[] = [
    {
      value: "sandbox",
      label: RUNTIME_MODE_COPY.sandbox,
      icon: CubeIcon,
      count: runtime.unsynced,
      accessibilityHint: runtime.unsynced > 0 ? RUNTIME_MODE_COPY.unsynced(runtime.unsynced) : undefined,
      disabled: !runtime.sides.sandbox,
    },
    { value: "host", label: RUNTIME_MODE_COPY.host, icon: DesktopIcon, disabled: !runtime.sides.host },
  ];
  return (
    <View style={styles.root}>
      <SegmentedControl
        segments={segments}
        value={runtime.mode}
        onChange={runtime.select}
        accessibilityLabel={RUNTIME_MODE_COPY.label}
        testID={testID}
      />
      {runtime.note ? (
        <Text variant="caption" color="textSecondary">
          {runtime.note}
        </Text>
      ) : null}
    </View>
  );
};

export default RuntimeSwitch;
