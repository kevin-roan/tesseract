import { useMemo } from "react";
import { View } from "react-native";
import { CheckIcon } from "phosphor-react-native";

import Button from "@/components/ui/button";
import Sheet from "@/components/ui/sheet";
import TextField from "@/components/ui/text-field";
import { useAppTheme } from "@/hooks/use-app-theme";

import type { RenameSheetState } from "../../types";
import createStyles from "./styles";

export type RenameProjectSheetProps = {
  state: RenameSheetState;
  title?: string;
  label?: string;
  testID?: string;
};

const RenameProjectSheet = ({ state, title = "Rename project", label = "Project name", testID = "rename-project" }: RenameProjectSheetProps) => {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  return (
    <Sheet visible={state.visible} onClose={state.close} title={title} avoidKeyboard testID={`${testID}-sheet`}>
      <TextField
        label={label}
        value={state.name}
        onChangeText={state.setName}
        error={state.error ?? undefined}
        hint={state.error ? undefined : state.hint}
        autoCapitalize="sentences"
        autoFocus
        selectTextOnFocus
        returnKeyType="done"
        onSubmitEditing={state.save}
        editable={!state.saving}
        testID={`${testID}-name`}
      />
      <View style={styles.actions}>
        <Button label="Save" icon={CheckIcon} onPress={state.save} loading={state.saving} stretch testID={`${testID}-save`} />
      </View>
    </Sheet>
  );
};

export default RenameProjectSheet;
