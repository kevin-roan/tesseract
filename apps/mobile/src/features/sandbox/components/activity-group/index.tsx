import { memo } from "react";
import { View } from "react-native";
import { CaretRightIcon } from "phosphor-react-native";

import Pressable from "@/components/ui/pressable";
import Text from "@/components/ui/text";
import { sameActivity, type TranscriptActivity } from "@/features/chat/utils/transcript";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import { HitSlop, IconSize } from "@/theme";

import { useActivityGroup } from "../../hooks/use-activity-group";
import AgentEvent from "../agent-event";
import createStyles from "./styles";

export type ActivityGroupProps = {
  activity: TranscriptActivity;
};

/** Claude's tool calls between two replies: "Working 00:04" while live, "Worked for 6m" once done; tap to unfold. */
const ActivityGroup = ({ activity }: ActivityGroupProps) => {
  const { theme, styles } = useThemeStyles(createStyles);
  const group = useActivityGroup(activity);

  return (
    <View style={styles.group}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: group.expanded, disabled: !group.toggle }}
        accessibilityLabel={[group.title, group.value].filter(Boolean).join(" ")}
        hitSlop={HitSlop.md}
        disabled={!group.toggle}
        onPress={group.toggle}
        style={styles.summary}
      >
        <Text variant="bodySmall" color="textTertiary">
          {group.title}
        </Text>
        {group.value ? (
          <Text variant="bodySmall" color={group.active ? "text" : "textTertiary"} tabular>
            {group.value}
          </Text>
        ) : null}
        {group.toggle ? (
          <View style={group.expanded ? styles.caretOpen : undefined}>
            <CaretRightIcon size={IconSize.xs} color={theme.colors.textTertiary} />
          </View>
        ) : null}
      </Pressable>
      {group.line && !group.expanded ? (
        <View style={styles.rail}>
          <Text variant="bodySmall" color="textSecondary" numberOfLines={2} testID="activity-line">
            {group.line}
          </Text>
        </View>
      ) : null}
      {group.expanded ? (
        <View style={styles.rail}>
          {activity.events.map((event) => (
            <AgentEvent key={event.seq} event={event} />
          ))}
        </View>
      ) : null}
    </View>
  );
};

export default memo(ActivityGroup, (previous, next) => sameActivity(previous.activity, next.activity));
