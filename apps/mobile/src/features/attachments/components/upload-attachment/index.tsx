import { useState } from "react";
import type { Upload } from "@tesseract/protocol";

import { useUploadSource } from "../../hooks/use-upload-source";
import { formatBytes } from "../../utils/files";
import AttachmentChip from "../attachment-chip";
import ImageViewer from "../image-viewer";

export type UploadAttachmentProps = {
  upload: Upload;
  large?: boolean;
  onPress?: () => void;
};

const UploadAttachment = ({ upload, large, onPress }: UploadAttachmentProps) => {
  const isImage = upload.kind === "image";
  const source = useUploadSource(upload.id, isImage);
  const [viewing, setViewing] = useState(false);
  const open = onPress ?? (isImage && source ? () => setViewing(true) : undefined);

  return (
    <>
      <AttachmentChip
        name={upload.name}
        kind={upload.kind}
        thumbnailUri={source?.uri}
        thumbnailHeaders={source?.headers}
        meta={formatBytes(upload.sizeBytes)}
        large={large}
        onPress={open}
      />
      {isImage ? (
        <ImageViewer visible={viewing} uri={source?.uri} headers={source?.headers} label={upload.name} onClose={() => setViewing(false)} />
      ) : null}
    </>
  );
};

export default UploadAttachment;
