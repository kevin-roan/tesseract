import { View } from "react-native";
import { GitForkIcon } from "phosphor-react-native";

import Pressable from "@/components/ui/pressable";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import { IconSize } from "@/theme";

import { FORKED_FROM_COPY } from "../../utils/content";
import { forkText, type ForkOrigin } from "../../utils/forks";
import createStyles from "./styles";

export type ForkedFromProps = {
  /** Nothing shows for a chat that is not a fork. */
  origin: ForkOrigin | null | undefined;
  /** Makes the original's title a link; leave out inside a row that is a button itself. */
  onOpen?: (runId: string) => void;
  /** Leaves the original's title out, in incognito. */
  redacted?: boolean;
};

/** GitHub's "forked from …" line, for a chat that began as a fork of another one. */
const ForkedFrom = ({ origin, onOpen, redacted = false }: ForkedFromProps) => {
  const { theme, styles } = useThemeStyles(createStyles);
  if (!origin) return null;
  const { runId } = origin;
  const title = redacted ? null : origin.title;
  const open = onOpen && runId ? () => onOpen(runId) : undefined;
  const content = (
    <>
      <GitForkIcon size={IconSize.xs} color={theme.colors.textTertiary} />
      <Text variant="caption" color="textTertiary" numberOfLines={1} style={styles.text}>
        {FORKED_FROM_COPY.prefix}{" "}
        <Text variant="caption" color={open ? "accentStrong" : "textSecondary"}>
          {title ?? FORKED_FROM_COPY.unknown}
        </Text>
      </Text>
    </>
  );
  if (!open) return <View style={styles.line}>{content}</View>;
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={forkText({ title, runId })} hitSlop={theme.spacing.sm} onPress={open} style={styles.line} testID="forked-from">
      {content}
    </Pressable>
  );
};

export default ForkedFrom;
