import { View } from "react-native";
import { DownloadSimpleIcon } from "phosphor-react-native";

import Button from "@/components/ui/button";
import Notice from "@/components/ui/notice";
import Sheet from "@/components/ui/sheet";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import createStyles from "./styles";

export type UpdateSheetProps = {
  visible: boolean;
  title: string;
  message: string;
  detail?: string | null;
  installLabel: string;
  laterLabel: string;
  installing: boolean;
  error?: string | null;
  errorTitle?: string;
  onInstall: () => void;
  onClose: () => void;
};

const UpdateSheet = ({ visible, title, message, detail, installLabel, laterLabel, installing, error, errorTitle, onInstall, onClose }: UpdateSheetProps) => {
  const { styles } = useThemeStyles(createStyles);
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={title}
      testID="update-sheet"
      footer={
        <View style={styles.actions}>
          <Button label={installLabel} icon={DownloadSimpleIcon} onPress={onInstall} loading={installing} stretch testID="update-sheet-install" />
          <Button label={laterLabel} variant="ghost" onPress={onClose} disabled={installing} stretch testID="update-sheet-later" />
        </View>
      }
    >
      <Text variant="body" color="textSecondary">
        {message}
      </Text>
      {detail ? (
        <Text variant="caption" color="textTertiary">
          {detail}
        </Text>
      ) : null}
      {error ? <Notice tone="danger" title={errorTitle} message={error} /> : null}
    </Sheet>
  );
};

export default UpdateSheet;
