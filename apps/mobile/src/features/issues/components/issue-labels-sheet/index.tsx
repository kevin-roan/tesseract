import { CheckIcon } from "phosphor-react-native";

import Button from "@/components/ui/button";
import Sheet from "@/components/ui/sheet";
import TextField from "@/components/ui/text-field";

import type { IssueLabelsState } from "../../hooks/use-issue-labels";
import { ISSUE_DETAIL_COPY } from "../../utils/content";

export type IssueLabelsSheetProps = {
  state: IssueLabelsState;
};

const IssueLabelsSheet = ({ state }: IssueLabelsSheetProps) => (
  <Sheet
    visible={state.visible}
    onClose={state.close}
    title={ISSUE_DETAIL_COPY.labelsSheet}
    avoidKeyboard
    testID="issue-labels-sheet"
    footer={<Button label={ISSUE_DETAIL_COPY.save} icon={CheckIcon} onPress={state.submit} stretch testID="issue-labels-save" />}
  >
    <TextField
      label={ISSUE_DETAIL_COPY.labelsField}
      hint={ISSUE_DETAIL_COPY.labelsHint}
      value={state.text}
      onChangeText={state.setText}
      autoFocus
      returnKeyType="done"
      onSubmitEditing={state.submit}
      testID="issue-labels-input"
    />
  </Sheet>
);

export default IssueLabelsSheet;
