import { ChatsCircleIcon, FolderSimplePlusIcon } from "phosphor-react-native";

import Button from "@/components/ui/button";
import Sheet from "@/components/ui/sheet";
import Text from "@/components/ui/text";
import TextField from "@/components/ui/text-field";

import type { ChatComposerState } from "../../hooks/use-chat-composer";
import { NEW_CHAT_COPY } from "../../utils/content";

export type NewProjectSheetProps = {
  state: ChatComposerState["newProject"];
};

/** Asks whether a new chat gets its own project folder, and what to call it. */
const NewProjectSheet = ({ state }: NewProjectSheetProps) => (
  <Sheet
    visible={state.visible}
    onClose={state.close}
    title={NEW_CHAT_COPY.title}
    avoidKeyboard
    testID="new-project-sheet"
    footer={
      <>
        <Button
          label={NEW_CHAT_COPY.create}
          icon={FolderSimplePlusIcon}
          onPress={() => void state.create()}
          loading={state.creating}
          stretch
          testID="new-project-create"
        />
        <Button
          label={NEW_CHAT_COPY.skip}
          icon={ChatsCircleIcon}
          variant="secondary"
          onPress={state.skip}
          disabled={state.creating}
          stretch
          testID="new-project-skip"
        />
      </>
    }
  >
    <Text variant="bodySmall" color="textSecondary">
      {NEW_CHAT_COPY.message}
    </Text>
    <TextField
      label={NEW_CHAT_COPY.nameLabel}
      value={state.name}
      onChangeText={state.setName}
      error={state.error ?? undefined}
      hint={state.error ? undefined : state.hint}
      autoCapitalize="none"
      autoCorrect={false}
      returnKeyType="done"
      onSubmitEditing={() => void state.create()}
      editable={!state.creating}
      testID="new-project-name"
    />
  </Sheet>
);

export default NewProjectSheet;
