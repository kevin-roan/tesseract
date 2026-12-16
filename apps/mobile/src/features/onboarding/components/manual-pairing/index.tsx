import { View } from "react-native";
import { QrCodeIcon } from "phosphor-react-native";

import Button from "@/components/ui/button";
import Notice from "@/components/ui/notice";
import PillTabs from "@/components/ui/pill-tabs";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import { ONBOARDING_COPY, SETUP_MODES, type SetupMode, type SetupStep } from "../../utils/content";
import SetupSteps from "../setup-steps";
import createStyles from "./styles";

export type ManualPairingProps = {
  mode: SetupMode;
  steps: readonly SetupStep[];
  onModeChange: (mode: SetupMode) => void;
  onScan: () => void;
  onManual: () => void;
};

const ManualPairing = ({ mode, steps, onModeChange, onScan, onManual }: ManualPairingProps) => {
  const { styles } = useThemeStyles(createStyles);

  return (
    <View style={styles.section} testID="onboarding-manual-section">
      <View style={styles.heading}>
        <Text variant="h3" accessibilityRole="header">
          {ONBOARDING_COPY.manualTitle}
        </Text>
        <Text variant="bodySmall" color="textSecondary">
          {ONBOARDING_COPY.manualSubtitle}
        </Text>
      </View>
      <PillTabs options={SETUP_MODES} value={mode} onChange={onModeChange} testID="onboarding-mode" />
      <SetupSteps steps={steps} />
      <Notice tone="warning" title={ONBOARDING_COPY.noticeTitle} message={ONBOARDING_COPY.notice} testID="onboarding-notice" />
      <View style={styles.actions}>
        <Button label={ONBOARDING_COPY.scan} icon={QrCodeIcon} variant="secondary" onPress={onScan} stretch testID="onboarding-pair" />
        <Button label={ONBOARDING_COPY.manual} variant="ghost" onPress={onManual} stretch testID="onboarding-manual" />
      </View>
    </View>
  );
};

export default ManualPairing;
