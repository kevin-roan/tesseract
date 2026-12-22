import { memo } from "react";
import { StyleSheet, View } from "react-native";
import type { InboxItem } from "@tesseract/protocol";

import Pressable from "@/components/ui/pressable";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import { formatRelativeTime } from "@/features/sandbox/utils/format";
import { ToneColors } from "@/lib/tone";
import { BorderWidth, IconSize, type Theme } from "@/theme";

import { INBOX_COPY } from "../../utils/content";
import { isUnread, needsAttention } from "../../utils/group";
import { inboxKindMeta } from "../../utils/kinds";
import { plainPreview } from "../../utils/preview";

export type InboxRowProps = {
  item: InboxItem;
  project: string | null;
  onPress: (item: InboxItem) => void;
  onLongPress?: (item: InboxItem) => void;
};

const BADGE = 40;

const createStyles = ({ colors, spacing, radius }: Theme) =>
  StyleSheet.create({
    card: {
      flexDirection: "row",
      gap: spacing.md,
      padding: spacing.base,
      borderRadius: radius.card,
      backgroundColor: colors.surface,
      borderWidth: BorderWidth.thin,
      borderColor: "transparent",
      overflow: "hidden",
    },
    read: { backgroundColor: colors.background, borderColor: colors.divider },
    badge: { width: BADGE, height: BADGE, borderRadius: BADGE / 2, alignItems: "center", justifyContent: "center" },
    body: { flex: 1, gap: spacing.xs },
    topLine: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    kind: { flexShrink: 1 },
    dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accentStrong },
    spacer: { flex: 1 },
  });

const InboxRow = ({ item, project, onPress, onLongPress }: InboxRowProps) => {
  const { theme, styles } = useThemeStyles(createStyles);
  const { colors } = theme;
  const meta = inboxKindMeta(item.kind);
  const tone = ToneColors[meta.tone];
  const unread = isUnread(item);
  const attention = needsAttention(item);
  const time = formatRelativeTime(item.updatedAt);
  const preview = item.body ? plainPreview(item.body) : "";
  const Icon = meta.icon;
  const heading = project ? `${project} · ${meta.label}` : meta.label;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[unread ? INBOX_COPY.unread : null, project, meta.label, item.title, item.body, time].filter(Boolean).join(", ")}
      accessibilityHint={onLongPress && unread ? INBOX_COPY.markHint : undefined}
      feedback="card"
      haptic="tap"
      onPress={() => onPress(item)}
      onLongPress={onLongPress ? () => onLongPress(item) : undefined}
      style={[styles.card, !unread && styles.read, attention && { borderColor: colors[tone.foreground] }]}
      testID={`inbox-item-${item.id}`}
    >
      <View style={[styles.badge, { backgroundColor: colors[unread ? tone.background : "backgroundElement"] }]}>
        <Icon size={IconSize.md} color={colors[unread ? tone.foreground : "textTertiary"]} weight={unread ? "fill" : "regular"} />
      </View>
      <View style={styles.body}>
        <View style={styles.topLine}>
          <Text variant="caption" color={unread ? tone.foreground : "textTertiary"} numberOfLines={1} style={styles.kind}>
            {heading}
          </Text>
          <View style={styles.spacer} />
          <Text variant="caption" color="textTertiary" tabular numberOfLines={1}>
            {time}
          </Text>
          {unread ? <View style={styles.dot} /> : null}
        </View>
        <Text variant="bodyStrong" color={unread ? "text" : "textSecondary"} numberOfLines={2}>
          {item.title}
        </Text>
        {preview ? (
          <Text variant="bodySmall" color="textSecondary" numberOfLines={2}>
            {preview}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
};

export default memo(InboxRow);
