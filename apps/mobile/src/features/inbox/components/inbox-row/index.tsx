import { memo } from "react";
import { StyleSheet, View } from "react-native";
import type { InboxItem } from "@tesseract/protocol";

import IconTile from "@/components/ui/icon-tile";
import Pressable from "@/components/ui/pressable";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import ForkedFrom from "@/features/chats/components/forked-from";
import { forkText, type ForkOrigin } from "@/features/chats/utils/forks";
import { formatRelativeTime } from "@/features/sandbox/utils/format";
import { frameworkIcon } from "@/features/sandbox/utils/icons";
import { ToneColors } from "@/lib/tone";
import { BorderWidth, IconSize, type Theme } from "@/theme";

import { INBOX_COPY } from "../../utils/content";
import { isUnread, needsAttention } from "../../utils/group";
import { inboxKindMeta } from "../../utils/kinds";
import { plainPreview } from "../../utils/preview";

export type InboxRowProps = {
  item: InboxItem;
  title: string;
  /** The chat the item's chat was forked from. */
  fork?: ForkOrigin | null;
  project: string | null;
  /** The project's framework, whose logo the card shows. */
  framework?: string;
  onPress: (item: InboxItem) => void;
  onLongPress?: (item: InboxItem) => void;
};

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
    body: { flex: 1, gap: spacing.xs },
    topLine: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    title: { flex: 1 },
    dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accentStrong },
  });

const InboxRow = ({ item, title, fork, project, framework, onPress, onLongPress }: InboxRowProps) => {
  const { theme, styles } = useThemeStyles(createStyles);
  const { colors } = theme;
  const meta = inboxKindMeta(item.kind);
  const tone = ToneColors[meta.tone];
  const unread = isUnread(item);
  const attention = needsAttention(item);
  const time = formatRelativeTime(item.updatedAt);
  const preview = item.body ? plainPreview(item.body) : "";
  const Badge = meta.badge;
  const heading = project ? `${project} · ${meta.label}` : meta.label;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[unread ? INBOX_COPY.unread : null, project, meta.label, title, fork ? forkText(fork) : null, item.body, time].filter(Boolean).join(", ")}
      accessibilityHint={onLongPress && unread ? INBOX_COPY.markHint : undefined}
      feedback="card"
      haptic="tap"
      onPress={() => onPress(item)}
      onLongPress={onLongPress ? () => onLongPress(item) : undefined}
      style={[styles.card, !unread && styles.read, attention && { borderColor: colors[tone.foreground] }]}
      testID={`inbox-item-${item.id}`}
    >
      <IconTile
        icon={frameworkIcon(framework)}
        size="md"
        badge={Badge ? <Badge size={IconSize.sm} color={colors[unread ? tone.foreground : "textTertiary"]} weight="fill" /> : undefined}
        testID={`inbox-item-${item.id}-icon`}
      />
      <View style={styles.body}>
        <View style={styles.topLine}>
          <Text variant="bodyStrong" color={unread ? "text" : "textSecondary"} numberOfLines={1} style={styles.title}>
            {title}
          </Text>
          <Text variant="caption" color="textTertiary" tabular numberOfLines={1}>
            {time}
          </Text>
          {unread ? <View style={styles.dot} /> : null}
        </View>
        <Text variant="caption" color={unread && Badge ? tone.foreground : "textTertiary"} numberOfLines={1}>
          {heading}
        </Text>
        <ForkedFrom origin={fork} />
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
