import { View } from "react-native";
import { TrashIcon } from "phosphor-react-native";

import Button from "@/components/ui/button";
import TextField from "@/components/ui/text-field";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import createStyles from "./styles";

export type SecretFormProps = {
  label: string;
  placeholder?: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  saveLabel: string;
  onSave: () => void;
  saving?: boolean;
  removeLabel: string;
  onRemove?: () => void;
  removing?: boolean;
  /** Mask the text; defaults to true. */
  secret?: boolean;
  testID: string;
};

const SecretForm = ({ label, placeholder, hint, value, onChange, saveLabel, onSave, saving = false, removeLabel, onRemove, removing = false, secret = true, testID }: SecretFormProps) => {
  const { styles } = useThemeStyles(createStyles);
  const busy = saving || removing;
  const inert = busy || value.trim() === "";

  return (
    <View style={styles.form} testID={testID}>
      <TextField
        label={label}
        placeholder={placeholder}
        hint={hint}
        value={value}
        onChangeText={onChange}
        secret={secret}
        mono
        textContentType="none"
        autoComplete="off"
        importantForAutofill="no"
        returnKeyType="done"
        onSubmitEditing={() => !inert && onSave()}
        editable={!busy}
        testID={`${testID}-input`}
      />
      <View style={styles.actions}>
        <Button label={saveLabel} size="sm" onPress={onSave} loading={saving} disabled={inert} testID={`${testID}-save`} />
        {onRemove ? (
          <Button label={removeLabel} icon={TrashIcon} size="sm" variant="danger" onPress={onRemove} loading={removing} disabled={busy} testID={`${testID}-remove`} />
        ) : null}
      </View>
    </View>
  );
};

export default SecretForm;
