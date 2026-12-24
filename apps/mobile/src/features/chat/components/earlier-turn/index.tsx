import { memo } from "react";
import { View } from "react-native";
import type { AgentRun } from "@tesseract/protocol";

import Markdown from "@/components/markdown";
import ReferencedImages from "@/features/attachments/components/referenced-images";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import ReplyActions from "../reply-actions";
import RunMessage from "../run-message";
import createStyles from "./styles";

export type EarlierTurnProps = {
  run: AgentRun;
  onFork?: (id: string) => void;
};

/** An earlier message of the chat and Claude's final reply to it, shown above the run being viewed. */
const EarlierTurn = ({ run, onFork }: EarlierTurnProps) => {
  const { styles } = useThemeStyles(createStyles);
  const reply = run.result?.trim() || run.error;

  return (
    <View style={styles.turn}>
      <RunMessage run={run} />
      {reply ? <Markdown color={run.result ? "bubbleAssistantText" : "danger"}>{reply}</Markdown> : null}
      <ReferencedImages text={run.result} />
      <ReplyActions id={run.id} text={run.result} onFork={onFork} forkTestID={`turn-${run.id}-fork`} />
    </View>
  );
};

export default memo(EarlierTurn);
