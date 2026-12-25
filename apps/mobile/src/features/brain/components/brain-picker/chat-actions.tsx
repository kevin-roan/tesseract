import { ArrowsClockwiseIcon, FloppyDiskIcon } from "phosphor-react-native";

import Row from "@/components/ui/row";

import type { BrainPickerState } from "../../hooks/use-brain-picker";
import { BRAIN_PICKER_COPY } from "../../utils/content";

export type ChatActionsProps = Pick<BrainPickerState, "save" | "updates">;

/** What the open chat can do for the brain. */
const ChatActions = ({ save, updates }: ChatActionsProps) => (
  <>
    {save ? (
      <Row
        title={BRAIN_PICKER_COPY.save}
        subtitle={save.summarizing ? BRAIN_PICKER_COPY.saving : BRAIN_PICKER_COPY.saveDetail}
        subtitleLines={2}
        icon={FloppyDiskIcon}
        iconColor="accentStrong"
        loading={save.busy || save.summarizing}
        onPress={save.onPress}
        testID="brain-save-chat"
      />
    ) : null}
    {updates.map((update) => (
      <Row
        key={update.id}
        title={BRAIN_PICKER_COPY.update(update.title)}
        titleLines={2}
        subtitle={update.writing ? BRAIN_PICKER_COPY.updating : undefined}
        icon={ArrowsClockwiseIcon}
        iconColor="accentStrong"
        loading={update.busy || update.writing}
        onPress={update.onPress}
        testID={`brain-update-${update.id}`}
      />
    ))}
  </>
);

export default ChatActions;
