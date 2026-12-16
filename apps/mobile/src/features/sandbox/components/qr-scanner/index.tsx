import { Linking, View } from "react-native";
import { CameraView, type BarcodeScanningResult } from "expo-camera";
import { ArrowCounterClockwiseIcon, QrCodeIcon } from "phosphor-react-native";

import Button from "@/components/ui/button";
import ListSection from "@/components/ui/list-section";
import Spinner from "@/components/ui/spinner";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import { IconSize } from "@/theme";

import type { ScannerPermission } from "../../hooks/use-qr-scanner";
import { QR_SCANNER } from "../../utils/pair-content";
import createStyles from "./styles";

export type QrScannerProps = {
  permission: ScannerPermission;
  onRequestPermission: () => void;
  onScanned: (result: BarcodeScanningResult) => void;
  paused: boolean;
  onRescan?: () => void;
  title?: string;
  footer?: string;
  promptMessage?: string;
};

const openSettings = () => void Linking.openSettings().catch(() => undefined);

const QrScanner = ({
  permission,
  onRequestPermission,
  onScanned,
  paused,
  onRescan,
  title = QR_SCANNER.title,
  footer = QR_SCANNER.footer,
  promptMessage = QR_SCANNER.promptMessage,
}: QrScannerProps) => {
  const { theme, styles } = useThemeStyles(createStyles);
  const granted = permission === "granted";
  const blocked = permission === "blocked";

  return (
    <ListSection title={title} footnote={granted ? footer : undefined} variant="plain">
      <View style={styles.viewport}>
        {granted ? (
          <CameraView
            style={styles.camera}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
            onBarcodeScanned={paused ? undefined : onScanned}
          />
        ) : permission === "unknown" ? (
          <Spinner />
        ) : (
          <View style={styles.prompt}>
            <QrCodeIcon size={IconSize["2xl"]} color={theme.colors.textTertiary} />
            <Text variant="bodySmall" color="textSecondary" style={styles.center}>
              {blocked ? QR_SCANNER.blockedMessage : promptMessage}
            </Text>
            {blocked ? (
              <Button label={QR_SCANNER.openSettings} variant="secondary" onPress={openSettings} />
            ) : (
              <Button label={QR_SCANNER.allow} onPress={onRequestPermission} />
            )}
          </View>
        )}
      </View>
      {granted && onRescan ? (
        <Button label={QR_SCANNER.rescan} icon={ArrowCounterClockwiseIcon} variant="secondary" size="sm" onPress={onRescan} />
      ) : null}
    </ListSection>
  );
};

export default QrScanner;
