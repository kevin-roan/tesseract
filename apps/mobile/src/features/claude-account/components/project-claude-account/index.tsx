import { SparkleIcon } from "phosphor-react-native";

import ListSection from "@/components/ui/list-section";
import Notice from "@/components/ui/notice";
import Row from "@/components/ui/row";
import ChoiceSheet from "@/features/chat/components/choice-sheet";

import type { ProjectClaudeAccountState } from "../../hooks/use-project-claude-account";
import { CLAUDE_ACCOUNTS_COPY } from "../../utils/accounts";

export type ProjectClaudeAccountProps = {
  state: ProjectClaudeAccountState;
  title?: string;
  testID?: string;
};

const ProjectClaudeAccount = ({ state, title = CLAUDE_ACCOUNTS_COPY.projectSection, testID = "project-claude-account" }: ProjectClaudeAccountProps) => (
  <>
    {state.error ? <Notice tone="danger" message={state.error} /> : null}
    <ListSection title={title} testID={testID}>
      <Row
        icon={SparkleIcon}
        title={CLAUDE_ACCOUNTS_COPY.projectRow}
        subtitle={state.summary}
        value={state.saving ? CLAUDE_ACCOUNTS_COPY.saving : undefined}
        chevron={state.canChoose}
        onPress={state.canChoose ? state.open : undefined}
        testID={`${testID}-row`}
      />
    </ListSection>
    <ChoiceSheet
      visible={state.sheetOpen}
      title={CLAUDE_ACCOUNTS_COPY.projectRow}
      footnote={CLAUDE_ACCOUNTS_COPY.projectSheetFootnote}
      options={state.options}
      selectedId={state.selectedId}
      onSelect={state.select}
      onClose={state.close}
    />
  </>
);

export default ProjectClaudeAccount;
