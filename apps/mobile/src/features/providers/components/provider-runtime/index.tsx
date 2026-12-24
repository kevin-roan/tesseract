import { View } from "react-native";

import Button from "@/components/ui/button";
import ListSection from "@/components/ui/list-section";
import TextField from "@/components/ui/text-field";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import type { ProviderRuntimeState } from "../../hooks/use-provider-runtime";
import { PROVIDER_COPY } from "../../utils/content";
import createStyles from "./styles";

const ProviderRuntime = ({ fields, change, canSave, save, saving }: ProviderRuntimeState) => {
  const { styles } = useThemeStyles(createStyles);
  return (
    <ListSection title={PROVIDER_COPY.runtimeTitle} variant="plain">
      <View style={styles.form}>
        {fields.map(({ id, label, hint, placeholder, multiline, value, error }) => (
          <TextField
            key={id}
            mono
            label={label}
            hint={hint}
            placeholder={placeholder}
            multiline={multiline}
            value={value}
            error={error}
            onChangeText={(text) => change(id, text)}
            editable={!saving}
            testID={`provider-${id}`}
          />
        ))}
        <View style={styles.actions}>
          <Button label={PROVIDER_COPY.runtimeSave} size="sm" onPress={save} loading={saving} disabled={!canSave} testID="provider-runtime-save" />
        </View>
      </View>
    </ListSection>
  );
};

export default ProviderRuntime;
