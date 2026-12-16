import { View } from "react-native";

import Button from "@/components/ui/button";
import Header from "@/components/ui/header";
import Notice from "@/components/ui/notice";
import Screen from "@/components/ui/screen";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import { useAuthScreen } from "../../hooks/use-auth-screen";
import { AUTH_COPY } from "../../utils/content";
import type { AuthMode } from "../../utils/form";
import AccountForm from "../account-form";
import AppleSignIn from "../apple-sign-in";
import createStyles from "./styles";

export type AuthScreenProps = { mode: AuthMode };

const AuthScreen = ({ mode }: AuthScreenProps) => {
  const screen = useAuthScreen(mode);
  const { styles } = useThemeStyles(createStyles);

  return (
    <Screen
      avoidKeyboard
      header={<Header title={screen.copy.title} subtitle={screen.copy.subtitle} onBack={screen.back} />}
      testID={`auth-${mode}`}
    >
      {screen.notice ? <Notice tone="warning" title={screen.notice.title} message={screen.notice.message} testID="auth-unavailable" /> : null}
      {screen.apple ? (
        <AppleSignIn mode={mode} dividerLabel={AUTH_COPY.orDivider} onPress={() => void screen.apple?.submit()} testID="auth-apple" />
      ) : null}
      <AccountForm
        mode={mode}
        draft={screen.draft}
        errors={screen.errors}
        message={screen.message}
        submitLabel={screen.copy.submit}
        submitting={screen.submitting}
        disabled={screen.blocked || (screen.busy && !screen.submitting)}
        onChange={screen.setField}
        onSubmit={() => void screen.submit()}
        testID="auth-form"
      />
      <Button label={screen.copy.switchLabel} variant="ghost" onPress={screen.switchMode} stretch testID="auth-switch" />
      <View style={styles.footer}>
        <Text variant="caption" color="textSecondary">
          {AUTH_COPY.footnote}
        </Text>
        <Button label={AUTH_COPY.pairWithout} variant="secondary" onPress={screen.pair} stretch testID="auth-pair" />
      </View>
    </Screen>
  );
};

export default AuthScreen;
