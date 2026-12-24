import { FlatList, View } from "react-native";
import { FileIcon, WarningIcon } from "phosphor-react-native";

import EmptyState from "@/components/ui/empty-state";
import Notice from "@/components/ui/notice";
import { SkeletonRows } from "@/components/ui/skeleton";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import type { useFilePreview } from "../../hooks/use-file-preview";
import { PREVIEW_COPY } from "../../utils/file-preview";
import createStyles from "./styles";

export type FilePreviewViewProps = {
  screen: ReturnType<typeof useFilePreview>;
};

const FilePreviewView = ({ screen }: FilePreviewViewProps) => {
  const { styles } = useThemeStyles(createStyles);
  const { preview } = screen;

  if (screen.loading) return <SkeletonRows count={8} />;
  if (screen.error) {
    return (
      <EmptyState
        icon={WarningIcon}
        title={PREVIEW_COPY.failedTitle}
        message={screen.error}
        actionLabel={PREVIEW_COPY.retry}
        onAction={screen.retry}
      />
    );
  }
  if (preview?.binary) return <EmptyState icon={FileIcon} title={PREVIEW_COPY.binaryTitle} message={PREVIEW_COPY.binaryMessage} />;
  if (!preview?.chunks.length) return <EmptyState icon={FileIcon} title={PREVIEW_COPY.empty} />;

  return (
    <FlatList
      style={styles.fill}
      contentContainerStyle={styles.content}
      data={preview.chunks}
      keyExtractor={(_chunk, index) => String(index)}
      renderItem={({ item }) => (
        <Text variant="code" selectable>
          {item}
        </Text>
      )}
      ListHeaderComponent={
        preview.truncated ? (
          <View style={styles.notice}>
            <Notice message={PREVIEW_COPY.truncated} />
          </View>
        ) : null
      }
      testID="file-preview"
    />
  );
};

export default FilePreviewView;
