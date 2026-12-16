import { DeviceMobileIcon } from "phosphor-react-native";
import type { TaildropTarget } from "@tesseract/protocol";

import EmptyState from "@/components/ui/empty-state";
import ListSection from "@/components/ui/list-section";
import Notice from "@/components/ui/notice";
import Row from "@/components/ui/row";
import Sheet from "@/components/ui/sheet";
import Text from "@/components/ui/text";

import { FILES_COPY } from "../../utils/content";
import { taildropTargetSubtitle } from "../../utils/describe";

export type TaildropSheetProps = {
  fileName: string | null;
  targets: TaildropTarget[];
  loading?: boolean;
  sendingTargetId?: string | null;
  error?: string | null;
  onSelect: (targetId: string) => void;
  onClose: () => void;
};

const TaildropSheet = ({ fileName, targets, loading = false, sendingTargetId = null, error, onSelect, onClose }: TaildropSheetProps) => (
  <Sheet visible={fileName !== null} onClose={onClose} title={FILES_COPY.taildropTitle} testID="taildrop-sheet">
    {fileName ? (
      <Text variant="bodySmall" color="textSecondary" numberOfLines={1}>
        {fileName}
      </Text>
    ) : null}
    {error ? <Notice tone="danger" message={error} /> : null}
    {loading ? (
      <EmptyState compact loading title={FILES_COPY.taildropLoading} />
    ) : targets.length === 0 ? (
      <EmptyState compact icon={DeviceMobileIcon} title={FILES_COPY.taildropEmptyTitle} message={FILES_COPY.taildropEmptyMessage} />
    ) : (
      <ListSection>
        {targets.map((target) => (
          <Row
            key={target.id}
            icon={DeviceMobileIcon}
            title={target.hostName}
            subtitle={sendingTargetId === target.id ? FILES_COPY.sending : taildropTargetSubtitle(target)}
            loading={sendingTargetId === target.id}
            onPress={target.online && sendingTargetId === null ? () => onSelect(target.id) : undefined}
          />
        ))}
      </ListSection>
    )}
  </Sheet>
);

export default TaildropSheet;
