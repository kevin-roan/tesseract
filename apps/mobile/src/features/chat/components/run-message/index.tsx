import { memo, useMemo } from "react";
import { View } from "react-native";
import type { AgentRun } from "@tesseract/protocol";

import Markdown from "@/components/markdown";
import Text from "@/components/ui/text";
import UploadAttachment from "@/features/attachments/components/upload-attachment";
import RunBrainContexts from "@/features/brain/components/run-brain-contexts";
import VoiceMessage from "@/features/voice/components/voice-message";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import { CONVERSATION_COPY } from "../../utils/content";
import { formatClock, partitionAttachments } from "../../utils/messages";
import createStyles from "./styles";

export type RunMessageProps = {
  run: Pick<AgentRun, "prompt" | "attachments" | "startedAt" | "brainContexts">;
  author?: string;
};

/** The prompt that started a turn, with its attachments. */
const RunMessage = ({ run, author = CONVERSATION_COPY.you }: RunMessageProps) => {
  const { styles } = useThemeStyles(createStyles);
  const { audio, images, files } = useMemo(() => partitionAttachments(run.attachments), [run.attachments]);
  const uploads = [...images, ...files];

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text variant="label" color="textSecondary" numberOfLines={1} style={styles.author}>
          {author}
        </Text>
        <Text variant="caption" color="textTertiary" tabular>
          {formatClock(run.startedAt)}
        </Text>
      </View>
      {run.brainContexts?.length ? <RunBrainContexts contexts={run.brainContexts} /> : null}
      {uploads.length > 0 ? (
        <View style={styles.attachments}>
          {uploads.map((upload) => (
            <UploadAttachment key={upload.id} upload={upload} large={upload.kind === "image"} />
          ))}
        </View>
      ) : null}
      {audio ? <VoiceMessage upload={audio} transcript={run.prompt} /> : <Markdown color="bubbleUserText">{run.prompt}</Markdown>}
    </View>
  );
};

export default memo(RunMessage);
