import { useState } from "react";
import { ScrollView } from "react-native";

import { useThemeStyles } from "@/hooks/use-theme-styles";

import type { DraftAttachment } from "../../types";
import { formatBytes } from "../../utils/files";
import AttachmentChip from "../attachment-chip";
import ImageViewer from "../image-viewer";
import createStyles from "./styles";

export type AttachmentTrayProps = {
  items: DraftAttachment[];
  /** Without them the tray only shows the files, e.g. on a queued message. */
  onRemove?: (key: string) => void;
  onRetry?: (key: string) => void;
  onPaste?: () => void;
  pasteLabel?: string;
  pasteMeta?: string;
};

const AttachmentTray = ({
  items,
  onRemove,
  onRetry,
  onPaste,
  pasteLabel = "Paste image",
  pasteMeta = "From clipboard",
}: AttachmentTrayProps) => {
  const { styles } = useThemeStyles(createStyles);
  const [viewingKey, setViewingKey] = useState<string | null>(null);
  if (items.length === 0 && !onPaste) return null;
  const viewing = items.find((item) => item.key === viewingKey && item.kind === "image" && item.uri) ?? null;

  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.tray}>
        {onPaste ? <AttachmentChip name={pasteLabel} kind="image" meta={pasteMeta} onPress={onPaste} /> : null}
        {items.map((item) => (
          <AttachmentChip
            key={item.key}
            name={item.name}
            kind={item.kind}
            thumbnailUri={item.uri}
            meta={item.sizeBytes !== null ? formatBytes(item.sizeBytes) : undefined}
            status={item.status}
            error={item.error}
            onPress={item.kind === "image" && item.uri ? () => setViewingKey(item.key) : undefined}
            onRemove={onRemove ? () => onRemove(item.key) : undefined}
            onRetry={onRetry ? () => onRetry(item.key) : undefined}
          />
        ))}
      </ScrollView>
      <ImageViewer visible={viewing !== null} uri={viewing?.uri} label={viewing?.name ?? ""} onClose={() => setViewingKey(null)} />
    </>
  );
};

export default AttachmentTray;
