import { useMemo, useRef } from "react";
import { View, type TextInput } from "react-native";
import { PlusIcon } from "phosphor-react-native";
import { LIMITS } from "@tesseract/protocol";

import Button from "@/components/ui/button";
import Notice from "@/components/ui/notice";
import PillTabs from "@/components/ui/pill-tabs";
import Sheet from "@/components/ui/sheet";
import Text from "@/components/ui/text";
import TextField from "@/components/ui/text-field";
import ListSection from "@/components/ui/list-section";
import { SwitchRow } from "@/components/ui/row";
import RunChoicePicker from "@/features/chat/components/run-choice-picker";
import { useAppTheme } from "@/hooks/use-app-theme";

import type { IssueFormState } from "../../hooks/use-issue-form";
import { ISSUE_FORM_COPY } from "../../utils/content";
import { HUMAN_ASSIGNEE_SEGMENTS, PRIORITY_SEGMENTS, STATUS_SEGMENTS } from "../../utils/options";
import createStyles from "./styles";

export type CreateIssueSheetProps = {
  state: IssueFormState;
  testID?: string;
};

const CreateIssueSheet = ({ state, testID = "create-issue" }: CreateIssueSheetProps) => {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const description = useRef<TextInput>(null);

  return (
    <Sheet
      visible={state.visible}
      onClose={state.close}
      title={ISSUE_FORM_COPY.title}
      avoidKeyboard
      testID={`${testID}-sheet`}
      footer={
        <>
          {state.error ? <Notice tone="danger" message={state.error} /> : null}
          <Button
            label={ISSUE_FORM_COPY.create}
            icon={PlusIcon}
            onPress={state.submit}
            loading={state.saving}
            stretch
            testID={`${testID}-submit`}
          />
        </>
      }
    >
      <View style={styles.content}>
        {state.projects.length > 0 ? (
          <View style={styles.field} testID={`${testID}-project`}>
            <Text variant="caption" color="textSecondary">
              {ISSUE_FORM_COPY.project}
            </Text>
            <PillTabs
              options={state.projects}
              value={state.project ?? ""}
              onChange={state.setProject}
             
            />
          </View>
        ) : null}
        <TextField
          label={ISSUE_FORM_COPY.titleLabel}
          placeholder={ISSUE_FORM_COPY.titlePlaceholder}
          value={state.title}
          onChangeText={state.setTitle}
          maxLength={LIMITS.maxIssueTitleLength}
          autoCapitalize="sentences"
          autoCorrect
          autoFocus
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => description.current?.focus()}
          editable={!state.saving}
          testID={`${testID}-title`}
        />
        <TextField
          ref={description}
          label={ISSUE_FORM_COPY.descriptionLabel}
          placeholder={ISSUE_FORM_COPY.descriptionPlaceholder}
          value={state.description}
          onChangeText={state.setDescription}
          maxLength={LIMITS.maxIssueDescriptionLength}
          autoCapitalize="sentences"
          autoCorrect
          multiline
          editable={!state.saving}
          testID={`${testID}-description`}
        />
        <View style={styles.field} testID={`${testID}-status`}>
          <Text variant="caption" color="textSecondary">
            {ISSUE_FORM_COPY.status}
          </Text>
          <PillTabs options={STATUS_SEGMENTS} value={state.status} onChange={state.setStatus} />
        </View>
        <View style={styles.field} testID={`${testID}-priority`}>
          <Text variant="caption" color="textSecondary">
            {ISSUE_FORM_COPY.priority}
          </Text>
          <PillTabs
            options={PRIORITY_SEGMENTS}
            value={state.priority}
            onChange={state.setPriority}
           
          />
        </View>
        <ListSection>
          <SwitchRow
            title={ISSUE_FORM_COPY.assignClaude}
            subtitle={state.claudeHint}
            value={state.claude}
            onValueChange={state.setClaude}
            disabled={state.saving}
            testID={`${testID}-claude`}
          />
        </ListSection>
        {state.claude ? (
          <RunChoicePicker choice={state.choice} disabled={state.saving} manageable={false} testID={testID} />
        ) : (
          <View style={styles.field} testID={`${testID}-assignee`}>
            <Text variant="caption" color="textSecondary">
              {ISSUE_FORM_COPY.assignee}
            </Text>
            <PillTabs options={HUMAN_ASSIGNEE_SEGMENTS} value={state.human} onChange={state.setHuman} />
          </View>
        )}
      </View>
    </Sheet>
  );
};

export default CreateIssueSheet;
