import { CheckIcon } from "phosphor-react-native";

import Button from "@/components/ui/button";
import Sheet from "@/components/ui/sheet";
import TextField from "@/components/ui/text-field";

import type { RenameSheetState } from "../../types";

export type RenameProjectSheetProps = {
  state: RenameSheetState;
  title?: string;
  label?: string;
  testID?: string;
};

const RenameProjectSheet = ({ state, title = "Rename project", label = "Project name", testID = "rename-project" }: RenameProjectSheetProps) => {
  return (
    <Sheet
      visible={state.visible}
      onClose={state.close}
      title={title}
      avoidKeyboard
      testID={`${testID}-sheet`}
      footer={<Button label="Save" icon={CheckIcon} onPress={state.save} loading={state.saving} stretch testID={`${testID}-save`} />}
    >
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
    </Sheet>
  );
};

export default RenameProjectSheet;
