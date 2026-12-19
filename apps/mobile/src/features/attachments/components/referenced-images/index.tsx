import { memo, useMemo, useState } from "react";
import { View } from "react-native";

import { useAgentImageSource } from "../../hooks/use-agent-image-source";
import { extractImagePaths } from "../../utils/image-paths";
import AttachmentChip from "../attachment-chip";
import ImageViewer from "../image-viewer";

const ReferencedImage = ({ path }: { path: string }) => {
  const source = useAgentImageSource(path);
  const [viewing, setViewing] = useState(false);
  const name = path.slice(path.lastIndexOf("/") + 1);

  return (
    <>
      <AttachmentChip
        name={name}
        kind="image"
        thumbnailUri={source?.uri}
        thumbnailHeaders={source?.headers}
        large
        onPress={source ? () => setViewing(true) : undefined}
      />
      <ImageViewer visible={viewing} uri={source?.uri} headers={source?.headers} label={name} onClose={() => setViewing(false)} />
    </>
  );
};

export type ReferencedImagesProps = { text: string | null | undefined };

/** Thumbnails of the image files an agent reply names by path, tap to enlarge. */
const ReferencedImages = ({ text }: ReferencedImagesProps) => {
  const paths = useMemo(() => (text ? extractImagePaths(text) : []), [text]);
  if (paths.length === 0) return null;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {paths.map((path) => (
        <ReferencedImage key={path} path={path} />
      ))}
    </View>
  );
};

export default memo(ReferencedImages);
