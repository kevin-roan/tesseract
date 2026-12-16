import { StyleSheet, View } from "react-native";
import type { Icon } from "phosphor-react-native";

import { useThemeStyles } from "@/hooks/use-theme-styles";
import { IconSize, ShellSize, type Theme } from "@/theme";

import Button from "../button";
import Spinner from "../spinner";
import Text from "../text";

export type EmptyStateProps = {
  title: string;
  message?: string;
  icon?: Icon;
  actionLabel?: string;
  onAction?: () => void;
  loading?: boolean;
  /** Takes only its own height instead of filling the screen. */
  compact?: boolean;
  testID?: string;
};

const createStyles = ({ spacing }: Theme) =>
  StyleSheet.create({
    root: { alignItems: "center", justifyContent: "center", gap: spacing.md, padding: spacing.xl },
    fill: { flexGrow: 1 },
    text: { alignItems: "center", gap: spacing.xs, maxWidth: ShellSize.emptyMaxWidth },
    action: { alignItems: "center" },
    center: { textAlign: "center" },
  });

const EmptyState = ({ title, message, icon: IconComponent, actionLabel, onAction, loading = false, compact = false, testID }: EmptyStateProps) => {
  const { theme, styles } = useThemeStyles(createStyles);
  return (
    <View style={[styles.root, !compact && styles.fill]} testID={testID}>
      {loading ? <Spinner /> : IconComponent ? <IconComponent size={IconSize.xl} color={theme.colors.textTertiary} /> : null}
      <View style={styles.text}>
        <Text variant="h4" style={styles.center}>
          {title}
        </Text>
        {message ? (
          <Text variant="bodySmall" color="textSecondary" style={styles.center}>
            {message}
          </Text>
        ) : null}
      </View>
      {actionLabel && onAction ? (
        <View style={styles.action}>
          <Button label={actionLabel} size="sm" variant="secondary" onPress={onAction} />
        </View>
      ) : null}
    </View>
  );
};

export default EmptyState;
