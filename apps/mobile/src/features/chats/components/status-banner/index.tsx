import { StyleSheet, View } from "react-native";

import Notice from "@/components/ui/notice";
import Progress from "@/components/ui/progress";
import type { HomeStatus } from "@/features/home/utils/status";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import type { Theme } from "@/theme";

import { STATUS_TONES } from "../../utils/content";

export type StatusBannerProps = { status: HomeStatus };

const createStyles = ({ spacing }: Theme) => StyleSheet.create({ banner: { gap: spacing.xs } });

const StatusBanner = ({ status }: StatusBannerProps) => {
  const { styles } = useThemeStyles(createStyles);
  return (
    <View style={styles.banner} testID={`home-status-${status.id}`}>
      <Notice
        tone={STATUS_TONES[status.id]}
        title={status.message ? status.title : undefined}
        message={status.message || status.title}
        actionLabel={status.actionLabel}
        onAction={status.onAction}
      />
      {typeof status.progress === "number" ? <Progress value={status.progress} tone="info" /> : null}
    </View>
  );
};

export default StatusBanner;
