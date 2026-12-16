import { View } from "react-native";
import { DownloadSimpleIcon, GlobeHemisphereWestIcon, SignOutIcon } from "phosphor-react-native";

import Button from "@/components/ui/button";
import EmptyState from "@/components/ui/empty-state";
import Header from "@/components/ui/header";
import ListSection from "@/components/ui/list-section";
import Notice from "@/components/ui/notice";
import Row from "@/components/ui/row";
import Screen from "@/components/ui/screen";
import { YourComputers } from "@/features/account-devices";
import DetailSection from "@/features/settings/components/detail-section";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import { useNetworkScreen } from "../../hooks/use-network-screen";
import { NETWORK_COPY, TAILSCALE_COPY } from "../../utils/content";
import TailscaleStatus from "../tailscale-status";
import createStyles from "./styles";

const NetworkView = () => {
  const { styles } = useThemeStyles(createStyles);
  const screen = useNetworkScreen();
  const { signIn } = screen;

  return (
    <Screen header={<Header title={NETWORK_COPY.screenTitle} subtitle={NETWORK_COPY.screenSubtitle} onBack={screen.back} />} testID="network-screen">
      {signIn.phase === "signed_out" || signIn.phase === "unavailable" ? (
        <>
          <EmptyState compact icon={GlobeHemisphereWestIcon} title={TAILSCALE_COPY.title} message={signIn.view.message} />
          <View style={styles.actions}>
            <Button
              label={TAILSCALE_COPY.continue}
              onPress={signIn.signIn}
              loading={signIn.signingIn}
              disabled={!signIn.available}
              stretch
              testID="network-sign-in"
            />
          </View>
        </>
      ) : null}
      <TailscaleStatus signIn={signIn} testID="network-tailscale" />
      {signIn.signedIn ? <YourComputers computers={screen.computers} testID="network-computers" /> : null}
      {screen.showStatus ? <DetailSection title={NETWORK_COPY.statusTitle} items={screen.rows} testID="network-rows" /> : null}
      {signIn.signedIn ? (
        <ListSection>
          <Row
            icon={DownloadSimpleIcon}
            title={NETWORK_COPY.receivedFiles}
            subtitle={NETWORK_COPY.receivedFilesSubtitle}
            chevron
            onPress={screen.openReceivedFiles}
            testID="network-received-files"
          />
        </ListSection>
      ) : null}
      {screen.error ? <Notice tone="danger" message={screen.error} /> : null}
      {screen.canSignOut ? (
        <Button
          label={TAILSCALE_COPY.signOut}
          icon={SignOutIcon}
          variant="secondary"
          loading={screen.signingOut}
          onPress={() => void screen.signOut()}
          stretch
          testID="network-sign-out"
        />
      ) : null}
    </Screen>
  );
};

export default NetworkView;
