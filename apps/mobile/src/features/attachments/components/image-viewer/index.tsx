import { Modal, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { Image } from "expo-image";
import { XIcon } from "phosphor-react-native";

import IconButton from "@/components/ui/icon-button";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import createStyles from "./styles";

export type ImageViewerProps = {
  visible: boolean;
  uri?: string | null;
  headers?: Record<string, string>;
  label: string;
  onClose: () => void;
};

/** Full-screen view of a sent image. */
const ImageViewer = ({ visible, uri, headers, label, onClose }: ImageViewerProps) => {
  const { styles } = useThemeStyles(createStyles);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <GestureHandlerRootView style={styles.root}>
        <Image
          source={{ uri: uri ?? undefined, headers }}
          style={styles.image}
          contentFit="contain"
          accessibilityLabel={label}
        />
        <View style={styles.close}>
          <IconButton icon={XIcon} label="Close" variant="filled" onPress={onClose} />
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
};

export default ImageViewer;
