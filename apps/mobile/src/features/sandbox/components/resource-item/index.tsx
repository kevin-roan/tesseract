import type { ReactNode } from "react";
import { View } from "react-native";
import type { Icon } from "phosphor-react-native";

import Badge, { type BadgeProps } from "@/components/ui/badge";
import Card from "@/components/ui/card";
import Pressable from "@/components/ui/pressable";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import { IconSize } from "@/theme";

import createStyles from "./styles";

export type ResourceItemProps = {
  title: string;
  subtitle?: string;
  meta?: string;
  icon?: Icon;
  badge?: BadgeProps;
  monospaceSubtitle?: boolean;
  onPress?: () => void;
  footer?: ReactNode;
  accessory?: ReactNode;
  children?: ReactNode;
  /** Below the footer, e.g. an expanded log view. */
  expanded?: ReactNode;
  testID?: string;
};

const ResourceItem = ({
  title,
  subtitle,
  meta,
  icon: IconComponent,
  badge,
  monospaceSubtitle = false,
  onPress,
  footer,
  accessory,
  children,
  expanded,
  testID,
}: ResourceItemProps) => {
  const { theme, styles } = useThemeStyles(createStyles);

  const summary = (
    <>
      <View style={styles.header}>
        {IconComponent ? (
          <View style={styles.icon}>
            <IconComponent size={IconSize.md} color={theme.colors.textSecondary} />
          </View>
        ) : null}
        <View style={styles.body}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text variant={monospaceSubtitle ? "code" : "bodySmall"} color="textSecondary" numberOfLines={2}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {badge ? <Badge {...badge} /> : null}
        {accessory}
      </View>
      {meta ? (
        <Text variant="caption" color="textTertiary" numberOfLines={1} tabular>
          {meta}
        </Text>
      ) : null}
      {children}
    </>
  );

  return (
    <Card padded={false} testID={testID}>
      {onPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={[title, subtitle, badge?.label].filter(Boolean).join(", ")}
          onPress={onPress}
          style={styles.summary}
        >
          {summary}
        </Pressable>
      ) : (
        <View style={styles.summary}>{summary}</View>
      )}
      {footer ? <View style={styles.footer}>{footer}</View> : null}
      {expanded}
    </Card>
  );
};

export default ResourceItem;
