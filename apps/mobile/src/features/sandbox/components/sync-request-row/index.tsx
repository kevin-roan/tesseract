import { useMemo } from "react";
import { ActivityIndicator, View } from "react-native";

import Button from "@/components/ui/button";
import StatusDot from "@/components/ui/status-dot";
import Text from "@/components/ui/text";
import { useAppTheme } from "@/hooks/use-app-theme";
import { ToneColors } from "@/lib/tone";

import type { SyncRequestView } from "../../utils/sync";
import createStyles from "./styles";

export type SyncRequestRowProps = {
  view: SyncRequestView;
  onCancel?: () => void;
  cancelling?: boolean;
  testID?: string;
};

const SyncRequestRow = ({ view, onCancel, cancelling = false, testID }: SyncRequestRowProps) => {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  return (
    <View style={styles.row} testID={testID}>
      <View style={styles.header}>
        {view.tone === "success" ? (
          <StatusDot tone="success" />
        ) : (
          <View
            style={[styles.dot, { backgroundColor: theme.colors[ToneColors[view.tone].foreground] }]}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          />
        )}
        <View style={styles.body}>
          <Text variant="body" numberOfLines={1}>
            {view.title}
          </Text>
          <Text variant="caption" color="textSecondary">
            {view.status}
          </Text>
        </View>
        {view.active && !view.cancellable ? <ActivityIndicator color={theme.colors.textSecondary} /> : null}
        {view.cancellable && onCancel ? (
          <Button
            label="Cancel"
            variant="secondary"
            size="sm"
            loading={cancelling}
            onPress={onCancel}
            accessibilityLabel={`Cancel ${view.title}`}
          />
        ) : null}
      </View>
      {view.conflicts.length > 0 ? (
        <View style={styles.conflicts}>
          <Text variant="caption" color="textSecondary">
            {view.conflictsLabel}
          </Text>
          <View style={styles.tree}>
            {view.conflicts.map((path) => (
              <View key={path} style={styles.leaf}>
                <View style={styles.branch} />
                <Text variant="code" color="danger" numberOfLines={1} ellipsizeMode="head" style={styles.path}>
                  {path}
                </Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
};

export default SyncRequestRow;
