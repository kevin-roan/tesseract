import { View } from "react-native";
import { Image } from "expo-image";

import Card from "@/components/ui/card";
import Text from "@/components/ui/text";
import { uploadKindOf } from "@/features/attachments/utils/files";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import type { AttachDraft } from "../../types";
import { ISLAND_COPY } from "../../utils/constants";
import createStyles from "./styles";

export type DraftPreviewProps = { draft: AttachDraft };

const DraftPreview = ({ draft }: DraftPreviewProps) => {
  const { styles } = useThemeStyles(createStyles);
  const images = draft.files.filter((file) => uploadKindOf(file.mimeType) === "image");
  const others = draft.files.length - images.length;

  return (
    <Card testID="draft-preview">
      {images.length > 0 ? (
        <View style={styles.thumbs}>
          {images.map((file) => (
            <Image key={file.uri} source={{ uri: file.uri }} contentFit="cover" style={styles.thumb} accessibilityLabel={file.name} />
          ))}
        </View>
      ) : null}
      {draft.text ? (
        <Text variant="bodySmall" numberOfLines={4}>
          {draft.text}
        </Text>
      ) : null}
      {others > 0 ? (
        <Text variant="caption" color="textTertiary" tabular>
          {ISLAND_COPY.files(others)}
        </Text>
      ) : null}
    </Card>
  );
};

export default DraftPreview;
