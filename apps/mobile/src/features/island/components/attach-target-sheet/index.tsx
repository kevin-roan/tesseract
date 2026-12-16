import { ChatsCircleIcon, ClockCounterClockwiseIcon, FolderSimpleIcon } from "phosphor-react-native";

import ListSection from "@/components/ui/list-section";
import Row from "@/components/ui/row";
import Sheet from "@/components/ui/sheet";

import { useAttachTarget } from "../../hooks/use-attach-target";
import { ATTACH_COPY } from "../../utils/constants";
import DraftPreview from "../draft-preview";

const AttachTargetSheet = () => {
  const target = useAttachTarget();

  return (
    <Sheet visible={target.visible} title={ATTACH_COPY.title} onClose={target.close} testID="attach-target-sheet">
      {target.draft ? <DraftPreview draft={target.draft} /> : null}
      <ListSection>
        <Row
          icon={ChatsCircleIcon}
          title={target.newChat.label}
          subtitle={target.newChat.detail}
          chevron
          onPress={() => target.select(target.newChat)}
          accessibilityLabel={target.newChat.label}
          testID="attach-new-chat"
        />
      </ListSection>
      {target.projects.length > 0 ? (
        <ListSection title={ATTACH_COPY.projects}>
          {target.projects.map((destination) => (
            <Row
              key={destination.id}
              icon={FolderSimpleIcon}
              title={destination.label}
              subtitle={destination.detail}
              chevron
              onPress={() => target.select(destination)}
              accessibilityLabel={destination.label}
              testID={`attach-project-${destination.id}`}
            />
          ))}
        </ListSection>
      ) : null}
      {target.chats.length > 0 ? (
        <ListSection title={ATTACH_COPY.chats}>
          {target.chats.map((destination) => (
            <Row
              key={destination.id}
              icon={ClockCounterClockwiseIcon}
              title={destination.label}
              subtitle={destination.detail}
              chevron
              onPress={() => target.select(destination)}
              accessibilityLabel={destination.label}
              testID={`attach-chat-${destination.id}`}
            />
          ))}
        </ListSection>
      ) : null}
    </Sheet>
  );
};

export default AttachTargetSheet;
