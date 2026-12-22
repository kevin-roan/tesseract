import { CheckIcon } from "phosphor-react-native";
import type { ProjectGitAction } from "@tesseract/protocol";

import Button from "@/components/ui/button";
import Sheet from "@/components/ui/sheet";
import TextField from "@/components/ui/text-field";

import { GIT_COPY } from "../../utils/git-actions";
import OptionMenu, { type OptionMenuItem } from "../option-menu";

export type GitSheetsState = {
  menuVisible: boolean;
  options: OptionMenuItem[];
  closeMenu: () => void;
  select: (id: string) => void;
  onDismissed?: () => void;
  commitVisible: boolean;
  closeCommit: () => void;
  message: string;
  setMessage: (message: string) => void;
  commit: () => void;
  pending: ProjectGitAction | null;
};

export type GitSheetsProps = {
  git: GitSheetsState;
  title?: string;
  testID: string;
};

const GitSheets = ({ git, title = GIT_COPY.menuTitle, testID }: GitSheetsProps) => (
  <>
    <OptionMenu
      visible={git.menuVisible}
      title={title}
      options={git.options}
      onSelect={git.select}
      onClose={git.closeMenu}
      onDismissed={git.onDismissed}
      testID={`${testID}-git`}
    />
    <Sheet
      visible={git.commitVisible}
      onClose={git.closeCommit}
      title={GIT_COPY.commitTitle}
      avoidKeyboard
      testID={`${testID}-commit-sheet`}
      footer={
        <Button
          label={GIT_COPY.commitSave}
          icon={CheckIcon}
          onPress={git.commit}
          loading={git.pending === "commit"}
          disabled={!git.message.trim()}
          stretch
          testID={`${testID}-commit`}
        />
      }
    >
      <TextField
        label={GIT_COPY.commitLabel}
        value={git.message}
        onChangeText={git.setMessage}
        autoCapitalize="sentences"
        autoFocus
        returnKeyType="done"
        onSubmitEditing={git.commit}
        editable={git.pending === null}
        testID={`${testID}-commit-message`}
      />
    </Sheet>
  </>
);

export default GitSheets;
