import { View } from "react-native";
import { KeyIcon } from "phosphor-react-native";

import Button from "@/components/ui/button";
import ListSection from "@/components/ui/list-section";
import Notice from "@/components/ui/notice";
import Text from "@/components/ui/text";
import TextField from "@/components/ui/text-field";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import type { PasswordFormState } from "../../hooks/use-password-form";
import { PASSWORD_COPY, PASSWORD_FIELDS } from "../../utils/content";
import createStyles from "./styles";

export type PasswordSectionProps = { form: PasswordFormState; testID?: string };

const PasswordSection = ({ form, testID = "account-password" }: PasswordSectionProps) => {
  const { styles } = useThemeStyles(createStyles);
  const editable = !form.saving;

  return (
    <ListSection title={PASSWORD_COPY.title} variant="plain" testID={testID}>
      {form.saved ? <Notice tone="success" message={PASSWORD_COPY.saved} testID={`${testID}-saved`} /> : null}
      {form.open ? (
        <View style={styles.form}>
          {form.needsCurrent ? (
            <TextField
              {...PASSWORD_FIELDS.currentPassword}
              value={form.draft.currentPassword}
              onChangeText={(value) => form.setField("currentPassword", value)}
              error={form.errors.currentPassword}
              secret
              autoComplete="current-password"
              textContentType="password"
              editable={editable}
              testID={`${testID}-current`}
            />
          ) : null}
          <TextField
            {...PASSWORD_FIELDS.newPassword}
            value={form.draft.newPassword}
            onChangeText={(value) => form.setField("newPassword", value)}
            error={form.errors.newPassword}
            secret
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="go"
            onSubmitEditing={() => void form.submit()}
            editable={editable}
            testID={`${testID}-new`}
          />
          {form.message ? <Notice tone="danger" message={form.message} /> : null}
          <Button label={PASSWORD_COPY.save} onPress={() => void form.submit()} loading={form.saving} stretch testID={`${testID}-save`} />
          <Button label={PASSWORD_COPY.cancel} variant="ghost" onPress={form.cancel} disabled={form.saving} stretch testID={`${testID}-cancel`} />
        </View>
      ) : (
        <>
          <Button label={form.title} icon={KeyIcon} variant="secondary" onPress={form.start} stretch testID={`${testID}-start`} />
          <Text variant="caption" color="textTertiary">
            {form.hint}
          </Text>
        </>
      )}
    </ListSection>
  );
};

export default PasswordSection;
