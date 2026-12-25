import { memo, useCallback } from "react";
import { StyleSheet, View } from "react-native";
import type { AgentRunChoice, VerdictAction, VerdictActionResult } from "@tesseract/protocol";

import Badge from "@/components/ui/badge";
import Row from "@/components/ui/row";
import { chosenAgent } from "@/features/chat/utils/providers";
import { useProviders } from "@/features/providers/hooks/use-providers";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import type { Theme } from "@/theme";

import { actionIcon, actionStateMeta, actionSubject, actionTitle } from "../../utils/status";
import VerdictAgentPicker from "../verdict-agent-picker";

export type VerdictActionRowProps = {
  action: VerdictAction;
  result: VerdictActionResult | undefined;
  index: number;
  disabled?: boolean;
  /** Opens the chat a prompt started. */
  onOpenRun?: (runId: string) => void;
  /** Lets the user switch what answers a prompt; left out once the verdict can't change. */
  onChooseAgent?: (index: number, choice: AgentRunChoice) => void;
};

const createStyles = ({ spacing }: Theme) => StyleSheet.create({ picker: { paddingHorizontal: spacing.base, paddingBottom: spacing.md } });

const VerdictActionRow = ({ action, result, index, disabled, onOpenRun, onChooseAgent }: VerdictActionRowProps) => {
  const { styles } = useThemeStyles(createStyles);
  const { settings } = useProviders();
  const choose = useCallback((choice: AgentRunChoice) => onChooseAgent?.(index, choice), [onChooseAgent, index]);
  const agent = action.kind === "prompt" ? chosenAgent(settings, action) : null;
  const state = actionStateMeta(result?.state ?? "pending");
  const title = `${index + 1}. ${actionTitle(action, agent?.label)}`;
  const subtitle = result?.detail ?? actionSubject(action) ?? undefined;
  const runId = action.kind === "prompt" ? result?.refId : null;
  const testID = `verdict-action-${index}`;
  return (
    <View>
      <Row
        title={title}
        subtitle={subtitle}
        subtitleLines={result?.state === "failed" ? 12 : 2}
        monoSubtitle={action.kind === "command" || result?.detail != null}
        icon={agent?.icon ?? actionIcon(action)}
        trailing={<Badge label={state.label} tone={state.tone} />}
        loading={result?.state === "running"}
        chevron={Boolean(runId && onOpenRun)}
        onPress={runId && onOpenRun ? () => onOpenRun(runId) : undefined}
        accessibilityLabel={[title, state.label, subtitle].filter(Boolean).join(", ")}
        testID={testID}
      />
      {action.kind === "prompt" && onChooseAgent ? (
        <View style={styles.picker}>
          <VerdictAgentPicker value={action} disabled={disabled} onChange={choose} testID={testID} />
        </View>
      ) : null}
    </View>
  );
};

export default memo(VerdictActionRow);
