import { View } from "react-native";
import { FolderPlusIcon } from "phosphor-react-native";

import Button from "@/components/ui/button";
import Notice from "@/components/ui/notice";
import TextField from "@/components/ui/text-field";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import type { ProjectDraft, ProjectDraftErrors, ProjectField } from "../../types";
import { NEW_PROJECT_COPY as COPY } from "../../utils/new-project";
import createStyles from "./styles";

export type ProjectFormProps = {
  /** Adds the git URL and branch fields. */
  clone: boolean;
  draft: ProjectDraft;
  errors: ProjectDraftErrors;
  locationHint: string;
  submitLabel: string;
  submitting: boolean;
  error: string | null;
  onChange: (field: ProjectField, value: string) => void;
  onSubmit: () => void;
};

const ProjectForm = ({ clone, draft, errors, locationHint, submitLabel, submitting, error, onChange, onSubmit }: ProjectFormProps) => {
  const { styles } = useThemeStyles(createStyles);

  return (
    <View style={styles.form}>
      {clone ? (
        <TextField
          label={COPY.gitUrl}
          value={draft.gitUrl}
          onChangeText={(value) => onChange("gitUrl", value)}
          error={errors.gitUrl}
          placeholder={COPY.gitUrlPlaceholder}
          keyboardType="url"
          textContentType="URL"
          autoCapitalize="none"
          autoCorrect={false}
          mono
          returnKeyType="next"
          editable={!submitting}
        />
      ) : null}
      <TextField
        label={clone ? COPY.nameOptional : COPY.name}
        value={draft.name}
        onChangeText={(value) => onChange("name", value)}
        error={errors.name}
        hint={locationHint}
        placeholder={COPY.namePlaceholder}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType={clone ? "next" : "go"}
        onSubmitEditing={clone ? undefined : onSubmit}
        editable={!submitting}
      />
      {clone ? (
        <TextField
          label={COPY.branch}
          value={draft.branch}
          onChangeText={(value) => onChange("branch", value)}
          error={errors.branch}
          hint={COPY.branchHint}
          placeholder={COPY.branchPlaceholder}
          autoCapitalize="none"
          autoCorrect={false}
          mono
          returnKeyType="go"
          onSubmitEditing={onSubmit}
          editable={!submitting}
        />
      ) : null}
      {error ? <Notice tone="danger" message={error} /> : null}
      <Button label={submitLabel} icon={FolderPlusIcon} onPress={onSubmit} loading={submitting} stretch />
    </View>
  );
};

export default ProjectForm;
