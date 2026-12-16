import { useMemo } from "react";
import { View } from "react-native";
import { CaretRightIcon } from "phosphor-react-native";

import Pressable from "@/components/ui/pressable";
import Badge from "@/components/ui/badge";
import Text from "@/components/ui/text";
import { useAppTheme } from "@/hooks/use-app-theme";
import { IconSize } from "@/theme";

import type { SessionSummary } from "../../utils/activity";
import createStyles from "./styles";

export type SessionRowProps = {
  rank: number;
  session: SessionSummary;
  onPress?: () => void;
  testID?: string;
};

const SessionRow = ({ rank, session, onPress, testID }: SessionRowProps) => {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const label = `${rank}. ${session.title}, ${session.tokens} tokens, ${session.meta}${session.active ? ", working now" : ""}`;

  const content = (
    <>
      <View style={styles.rank}>
        <Text variant="caption" color="textSecondary" style={styles.rankText}>
          {rank}
        </Text>
      </View>
      <View style={styles.body}>
        <Text variant="label" numberOfLines={1}>
          {session.title}
        </Text>
        <Text variant="caption" color="textTertiary" numberOfLines={1}>
          {session.meta}
        </Text>
      </View>
      <View style={styles.end}>
        <Text variant="label" style={styles.value}>
          {session.tokens}
        </Text>
        {session.active ? <Badge label="Working" tone="success" /> : null}
      </View>
      {onPress ? <CaretRightIcon size={IconSize.sm} color={theme.colors.textTertiary} /> : null}
    </>
  );

  return onPress ? (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.row} testID={testID}>
      {content}
    </Pressable>
  ) : (
    <View style={styles.row} accessible accessibilityLabel={label} testID={testID}>
      {content}
    </View>
  );
};

export default SessionRow;
