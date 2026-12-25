import type { BrainContextDetail } from "@tesseract/protocol";
import { ArrowsClockwiseIcon, ChatsCircleIcon, ClockIcon, FileTextIcon, FolderSimpleIcon } from "phosphor-react-native";

import Markdown from "@/components/markdown";
import Button from "@/components/ui/button";
import Card from "@/components/ui/card";
import ListSection from "@/components/ui/list-section";
import Notice from "@/components/ui/notice";
import Row from "@/components/ui/row";
import Text from "@/components/ui/text";
import { formatRelativeTime } from "@/features/sandbox/utils/format";

import type { BrainContextScreenState } from "../../hooks/use-brain-context-screen";
import { BRAIN_CONTEXT_COPY, BRAIN_COPY } from "../../utils/content";
import { hasText } from "../../utils/contexts";

export type BrainDetailProps = { context: BrainContextDetail; screen: BrainContextScreenState };

const BrainDetail = ({ context, screen }: BrainDetailProps) => {
  const { update, openSource } = screen;
  const written = hasText(context);
  return (
    <>
      {screen.writing ? <Notice tone="info" message={written ? BRAIN_CONTEXT_COPY.updating : BRAIN_CONTEXT_COPY.writing} testID="brain-writing" /> : null}
      {!screen.writing && context.error ? (
        <Notice
          tone={written ? "warning" : "danger"}
          title={written ? BRAIN_CONTEXT_COPY.updateFailedTitle : BRAIN_CONTEXT_COPY.failedTitle}
          message={context.error}
          actionLabel={BRAIN_CONTEXT_COPY.tryAgain}
          onAction={update ?? undefined}
          testID="brain-error"
        />
      ) : null}
      {context.summary ? <Text color="textSecondary">{context.summary}</Text> : null}
      <ListSection>
        <Row title={BRAIN_CONTEXT_COPY.project} icon={FolderSimpleIcon} value={screen.project ?? BRAIN_COPY.general} />
        <Row title={BRAIN_CONTEXT_COPY.updated} icon={ClockIcon} value={formatRelativeTime(context.updatedAt)} />
        {openSource ? (
          <Row title={BRAIN_CONTEXT_COPY.source} icon={ChatsCircleIcon} chevron accessibilityHint={BRAIN_CONTEXT_COPY.openSource} onPress={openSource} testID="brain-source" />
        ) : null}
        {written ? <Row title={BRAIN_CONTEXT_COPY.file} subtitle={context.path} subtitleLines={2} monoSubtitle icon={FileTextIcon} /> : null}
      </ListSection>
      {openSource ? (
        <Button
          label={BRAIN_CONTEXT_COPY.refresh}
          icon={ArrowsClockwiseIcon}
          variant="secondary"
          stretch
          loading={screen.updating}
          disabled={!update}
          onPress={update ?? undefined}
          testID="brain-refresh"
        />
      ) : null}
      <ListSection title={BRAIN_CONTEXT_COPY.text} empty={BRAIN_CONTEXT_COPY.empty}>
        {context.content ? (
          <Card>
            <Markdown testID="brain-content">{context.content}</Markdown>
          </Card>
        ) : null}
      </ListSection>
    </>
  );
};

export default BrainDetail;
