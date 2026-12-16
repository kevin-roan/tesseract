import { Children, Fragment, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { useThemeStyles } from "@/hooks/use-theme-styles";
import { HitSlop, type Theme } from "@/theme";

import Card from "../card";
import Pressable from "../pressable";
import { SkeletonRows } from "../skeleton";
import Text from "../text";

export type ListSectionProps = {
  title?: string;
  count?: number;
  actionLabel?: string;
  onAction?: () => void;
  footnote?: string;
  /** Shown instead of the rows while true. */
  loading?: boolean;
  /** Shown when there are no children. */
  empty?: ReactNode;
  /** `card` draws one bordered group with dividers, `plain` just stacks. */
  variant?: "card" | "plain";
  children?: ReactNode;
  testID?: string;
};

const createStyles = ({ colors, spacing }: Theme) =>
  StyleSheet.create({
    section: { gap: spacing.sm },
    header: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.xs },
    title: { flex: 1 },
    divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.divider, marginLeft: spacing.base },
    plain: { gap: spacing.sm },
    inset: { paddingHorizontal: spacing.xs },
    empty: { padding: spacing.base },
  });

const ListSection = ({ title, count, actionLabel, onAction, footnote, loading = false, empty, variant = "card", children, testID }: ListSectionProps) => {
  const { styles } = useThemeStyles(createStyles);
  const items = Children.toArray(children);

  const rows =
    variant === "plain" ? (
      <View style={styles.plain}>{items}</View>
    ) : (
      items.map((item, index) => (
        <Fragment key={index}>
          {index > 0 ? <View style={styles.divider} /> : null}
          {item}
        </Fragment>
      ))
    );

  const emptyBody =
    typeof empty === "string" ? (
      <View style={styles.empty}>
        <Text variant="bodySmall" color="textSecondary">
          {empty}
        </Text>
      </View>
    ) : (
      empty
    );

  const body = loading ? <SkeletonRows /> : items.length > 0 ? rows : emptyBody;

  return (
    <View style={styles.section} testID={testID}>
      {title ? (
        <View style={styles.header}>
          <Text variant="overline" color="textSecondary" accessibilityRole="header" style={styles.title}>
            {count === undefined ? title : `${title}  ${count}`}
          </Text>
          {actionLabel && onAction ? (
            <Pressable accessibilityRole="button" accessibilityLabel={actionLabel} hitSlop={HitSlop.lg} onPress={onAction}>
              <Text variant="overline" color="accentStrong">
                {actionLabel}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {body ? variant === "card" ? <Card padded={false}>{body}</Card> : body : null}
      {footnote ? (
        <Text variant="caption" color="textTertiary" style={styles.inset}>
          {footnote}
        </Text>
      ) : null}
    </View>
  );
};

export default ListSection;
