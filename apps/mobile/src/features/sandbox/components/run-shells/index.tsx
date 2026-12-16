import { View } from "react-native";
import { TerminalWindowIcon } from "phosphor-react-native";
import type { AgentShell } from "@tesseract/protocol";

import Pressable from "@/components/ui/pressable";
import Spinner from "@/components/ui/spinner";
import StatusDot from "@/components/ui/status-dot";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import { IconSize } from "@/theme";

import type { useAgentShells } from "../../hooks/use-agent-shells";
import createStyles from "./styles";

export type RunShellsProps = { shells: ReturnType<typeof useAgentShells> };

const summary = (count: number) => (count === 1 ? "1 shell running" : count > 1 ? `${count} shells running` : "Shells ended");

/** Background shells Claude left running, like a dev server; tap one to follow its output. */
const RunShells = ({ shells }: RunShellsProps) => {
  const { theme, styles } = useThemeStyles(createStyles);
  if (shells.shells.length === 0) return null;

  return (
    <View style={styles.card} testID="run-shells">
      <View style={styles.header}>
        <StatusDot tone="success" size="sm" live={shells.runningCount > 0} />
        <Text variant="label" color="textSecondary">
          {summary(shells.runningCount)}
        </Text>
      </View>
      {shells.shells.map((shell: AgentShell) => {
        const open = shell.id === shells.openId;
        return (
          <View key={shell.id} style={styles.item}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${shell.command}, ${shell.running ? "running" : "ended"}`}
              accessibilityHint={open ? "Hides the output" : "Shows the output"}
              accessibilityState={{ expanded: open }}
              onPress={() => shells.toggle(shell.id)}
              style={styles.row}
              testID={`run-shell-${shell.id}`}
            >
              <TerminalWindowIcon size={IconSize.sm} color={theme.colors.textTertiary} />
              <Text variant="code" color={shell.running ? "text" : "textTertiary"} numberOfLines={1} style={styles.command}>
                {shell.command}
              </Text>
            </Pressable>
            {open ? (
              <View style={styles.log}>
                {shells.logLoading ? (
                  <Spinner />
                ) : (
                  <Text variant="code" color="textSecondary" selectable>
                    {shells.logText || "No output yet."}
                  </Text>
                )}
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
};

export default RunShells;
