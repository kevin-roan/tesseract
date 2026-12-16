import { View } from "react-native";
import { GlobeHemisphereWestIcon } from "phosphor-react-native";

import Button from "@/components/ui/button";
import ListSection from "@/components/ui/list-section";
import Notice from "@/components/ui/notice";
import Row from "@/components/ui/row";
import Screen from "@/components/ui/screen";
import Text from "@/components/ui/text";
import { YourComputers } from "@/features/account-devices";
import TailscaleStatus from "@/features/network/components/tailscale-status";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import { useOnboardingScreen } from "../../hooks/use-onboarding-screen";
import { ONBOARDING_COPY } from "../../utils/content";
import ManualPairing from "../manual-pairing";
import createStyles from "./styles";

const OnboardingView = () => {
  const { styles } = useThemeStyles(createStyles);
  const screen = useOnboardingScreen();
  const { tailscale } = screen;

  return (
    <Screen
      testID="onboarding-welcome"
      avoidKeyboard={false}
      footer={
        <View style={styles.footer}>
          {screen.started ? null : (
            <>
              <Button
                label={ONBOARDING_COPY.continueWithTailscale}
                size="lg"
                onPress={tailscale.signIn}
                loading={tailscale.signingIn}
                disabled={!screen.canSignIn}
                stretch
                testID="onboarding-tailscale"
              />
              <Text variant="caption" color="textTertiary" style={styles.hint}>
                {ONBOARDING_COPY.tailscaleHint}
              </Text>
            </>
          )}
          {screen.showAccountSignIn ? (
            <>
              <Button label={ONBOARDING_COPY.signIn} variant="secondary" onPress={screen.signIn} stretch testID="onboarding-sign-in" />
              <Button label={ONBOARDING_COPY.signUp} variant="ghost" onPress={screen.signUp} stretch testID="onboarding-sign-up" />
            </>
          ) : null}
          {screen.canToggleManual ? (
            <Button label={screen.manualToggleLabel} variant="ghost" onPress={screen.toggleManual} stretch testID="onboarding-manual-toggle" />
          ) : null}
        </View>
      }
    >
      <View style={styles.heading}>
        <Text variant="h2" accessibilityRole="header">
          {screen.title}
        </Text>
        <Text variant="body" color="textSecondary">
          {screen.subtitle}
        </Text>
      </View>
      {screen.notice ? <Notice tone="warning" title={screen.notice.title} message={screen.notice.message} testID="onboarding-unavailable" /> : null}
      <TailscaleStatus signIn={tailscale} testID="onboarding-tailscale-status" />
      {screen.signedIn ? (
        <>
          <YourComputers computers={screen.computers} testID="onboarding-computers" />
          <ListSection>
            <Row
              icon={GlobeHemisphereWestIcon}
              title={screen.account.title}
              subtitle={screen.account.subtitle}
              chevron
              onPress={screen.account.open}
              testID="onboarding-account"
            />
          </ListSection>
        </>
      ) : null}
      {screen.manualOpen ? (
        <ManualPairing mode={screen.mode} steps={screen.steps} onModeChange={screen.setMode} onScan={screen.scan} onManual={screen.manual} />
      ) : null}
    </Screen>
  );
};

export default OnboardingView;
