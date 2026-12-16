import { View } from "react-native";

import Button from "@/components/ui/button";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import createStyles from "./styles";

export type HostStreamActionsProps = {
  resetLabel: string;
  saveLabel: string;
  onReset: () => void;
  onSave: () => void;
  canSave: boolean;
  saving: boolean;
  disabled?: boolean;
};

const HostStreamActions = ({ resetLabel, saveLabel, onReset, onSave, canSave, saving, disabled = false }: HostStreamActionsProps) => {
  const { styles } = useThemeStyles(createStyles);

  return (
    <View style={styles.actions}>
      <View style={styles.action}>
        <Button label={resetLabel} variant="secondary" stretch disabled={disabled || saving} onPress={onReset} testID="stream-reset" />
      </View>
      <View style={styles.action}>
        <Button label={saveLabel} stretch loading={saving} disabled={disabled || !canSave} onPress={onSave} testID="stream-save" />
      </View>
    </View>
  );
};

export default HostStreamActions;
