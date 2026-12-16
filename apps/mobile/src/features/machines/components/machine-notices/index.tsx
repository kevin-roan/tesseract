import { StyleSheet, View } from "react-native";

import Notice from "@/components/ui/notice";
import type { IssueNotice } from "@/features/sandbox/types";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import type { Theme } from "@/theme";

import { NOTICE_COPY } from "../../utils/content";

export type MachineNoticesProps = {
  missingToken: boolean;
  issue: IssueNotice | null;
  error: string | null;
  repair: () => void;
  onPair: () => void;
  onRetry?: () => void;
};

const createStyles = ({ spacing, gutter }: Theme) =>
  StyleSheet.create({ list: { gap: spacing.sm, paddingHorizontal: gutter, paddingTop: spacing.md } });

/** What is wrong with the active machine, with the way out. Nothing when all is well. */
const MachineNotices = ({ missingToken, issue, error, repair, onPair, onRetry }: MachineNoticesProps) => {
  const { styles } = useThemeStyles(createStyles);
  if (!missingToken && !issue && !error) return null;
  return (
    <View style={styles.list} testID="machine-notices">
      {missingToken ? (
        <Notice tone="warning" title={NOTICE_COPY.tokenTitle} message={NOTICE_COPY.tokenMessage} actionLabel={NOTICE_COPY.pair} onAction={onPair} />
      ) : null}
      {issue ? <Notice tone="danger" title={issue.title} message={issue.message} actionLabel={issue.actionLabel} onAction={repair} /> : null}
      {error ? <Notice tone="danger" message={error} actionLabel={onRetry ? NOTICE_COPY.retry : undefined} onAction={onRetry} /> : null}
    </View>
  );
};

export default MachineNotices;
