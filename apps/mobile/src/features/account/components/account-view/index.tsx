import { View } from "react-native";
import { ArrowsClockwiseIcon, SignOutIcon, TrashIcon, UserCircleIcon } from "phosphor-react-native";

import Button from "@/components/ui/button";
import EmptyState from "@/components/ui/empty-state";
import Header from "@/components/ui/header";
import ListSection from "@/components/ui/list-section";
import Notice from "@/components/ui/notice";
import Screen from "@/components/ui/screen";
import Text from "@/components/ui/text";
import { YourComputers } from "@/features/account-devices";
import DetailSection from "@/features/settings/components/detail-section";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import { useAccountScreen } from "../../hooks/use-account-screen";
import { ACCOUNT_COPY, AUTH_COPY } from "../../utils/content";
import AccountDevices from "../account-devices";
import PasswordSection from "../password-section";
import createStyles from "./styles";

const AccountView = () => {
  const { styles } = useThemeStyles(createStyles);
  const screen = useAccountScreen();
  const { account, network, devices } = screen;

  return (
    <Screen
      refreshing={screen.refreshing}
      onRefresh={account ? screen.refresh : undefined}
      header={<Header title={ACCOUNT_COPY.screenTitle} subtitle={ACCOUNT_COPY.screenSubtitle} onBack={screen.nav.back} />}
      testID="account-screen"
    >
      {screen.notice ? <Notice tone="warning" title={screen.notice.title} message={screen.notice.message} testID="account-unavailable" /> : null}
      {!account && screen.hydrated ? (
        <>
          <EmptyState compact icon={UserCircleIcon} title={ACCOUNT_COPY.signedOutTitle} message={ACCOUNT_COPY.signedOutMessage} />
          <View style={styles.actions}>
            <Button label={AUTH_COPY.submitSignIn} onPress={screen.nav.signIn} disabled={screen.notice !== null} stretch />
            <Button label={AUTH_COPY.submitSignUp} variant="secondary" onPress={screen.nav.signUp} disabled={screen.notice !== null} stretch />
          </View>
        </>
      ) : null}
      {account ? (
        <>
          {screen.error ? <Notice tone="danger" message={screen.error} /> : null}
          <YourComputers computers={screen.computers} />
          <DetailSection title={ACCOUNT_COPY.accountTitle} items={screen.accountRows} testID="account-rows" />
          <DetailSection title={ACCOUNT_COPY.networkTitle} items={network.rows} testID="account-network-rows" />
          {network.error ? <Notice tone="danger" message={network.error} /> : null}
          {network.canReconnect ? (
            <Button
              label={ACCOUNT_COPY.reconnect}
              icon={ArrowsClockwiseIcon}
              variant="secondary"
              loading={network.reconnecting}
              onPress={network.reconnect}
              stretch
              testID="account-reconnect"
            />
          ) : null}
          {devices.error ? <Notice tone="danger" message={devices.error} /> : null}
          <AccountDevices devices={devices} />
          <PasswordSection form={screen.password} />
          <ListSection title={ACCOUNT_COPY.sessionTitle} variant="plain" testID="account-session">
            <Button
              label={ACCOUNT_COPY.signOut}
              icon={SignOutIcon}
              variant="secondary"
              loading={screen.signingOut}
              disabled={screen.deleting}
              onPress={() => void screen.signOut()}
              stretch
              testID="account-sign-out"
            />
            <Button
              label={ACCOUNT_COPY.deleteAccount}
              icon={TrashIcon}
              variant="danger"
              loading={screen.deleting}
              disabled={screen.signingOut}
              onPress={() => void screen.deleteAccount()}
              stretch
              testID="account-delete"
            />
            <Text variant="caption" color="textTertiary">
              {ACCOUNT_COPY.deleteFootnote}
            </Text>
          </ListSection>
        </>
      ) : null}
    </Screen>
  );
};

export default AccountView;
