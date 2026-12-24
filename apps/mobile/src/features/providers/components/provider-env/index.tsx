import { View } from "react-native";
import { TrashIcon } from "phosphor-react-native";

import Button from "@/components/ui/button";
import ListSection from "@/components/ui/list-section";
import Notice from "@/components/ui/notice";
import Row, { SwitchRow } from "@/components/ui/row";
import Sheet from "@/components/ui/sheet";
import TextField from "@/components/ui/text-field";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import type { ProviderEnvState } from "../../hooks/use-provider-env";
import { PROVIDER_COPY } from "../../utils/content";
import createStyles from "./styles";

const ProviderEnv = ({ rows, add, edit, sheet }: ProviderEnvState) => {
  const { styles } = useThemeStyles(createStyles);
  const { draft, change } = sheet;
  const busy = sheet.saving || sheet.removing;
  return (
    <>
      <ListSection title={PROVIDER_COPY.envTitle} actionLabel={PROVIDER_COPY.envAdd} onAction={add} empty={PROVIDER_COPY.envEmpty} testID="provider-env">
        {rows.map(({ name, detail }) => (
          <Row key={name} title={name} subtitle={detail} chevron onPress={() => edit(name)} testID={`provider-env-${name}`} />
        ))}
      </ListSection>
      <Sheet
        visible={sheet.visible}
        title={sheet.title}
        onClose={sheet.close}
        avoidKeyboard
        footer={<Button label={PROVIDER_COPY.envSave} onPress={sheet.submit} loading={sheet.saving} disabled={busy} stretch testID="provider-env-save" />}
        testID="provider-env-sheet"
      >
        <View style={styles.form}>
          <TextField
            mono
            label={PROVIDER_COPY.envName}
            placeholder={PROVIDER_COPY.envNamePlaceholder}
            value={draft.name}
            error={sheet.errors.name}
            onChangeText={(name) => change({ name })}
            editable={!busy}
            testID="provider-env-name"
          />
          <TextField
            mono
            secret={draft.secret}
            label={PROVIDER_COPY.envValue}
            hint={sheet.valueHint}
            value={draft.value}
            error={sheet.errors.value}
            onChangeText={(value) => change({ value })}
            textContentType="none"
            autoComplete="off"
            importantForAutofill="no"
            editable={!busy}
            testID="provider-env-value"
          />
          <SwitchRow
            title={PROVIDER_COPY.envSecret}
            subtitle={PROVIDER_COPY.envSecretHint}
            value={draft.secret}
            onValueChange={(secret) => change({ secret })}
            disabled={busy}
            testID="provider-env-secret"
          />
          {sheet.failure ? <Notice tone="danger" message={sheet.failure} /> : null}
          {sheet.remove ? (
            <Button label={PROVIDER_COPY.envRemove} icon={TrashIcon} variant="danger" onPress={sheet.remove} loading={sheet.removing} disabled={busy} testID="provider-env-remove" />
          ) : null}
        </View>
      </Sheet>
    </>
  );
};

export default ProviderEnv;
