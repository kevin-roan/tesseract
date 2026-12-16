import Header from "@/components/ui/header";
import PillTabs from "@/components/ui/pill-tabs";
import Screen from "@/components/ui/screen";

import type { NewProjectState } from "../../hooks/use-new-project";
import { NEW_PROJECT_COPY } from "../../utils/new-project";
import ProjectForm from "../project-form";

export type NewProjectFormProps = {
  project: NewProjectState;
};

const NewProjectForm = ({ project }: NewProjectFormProps) => {
  const { form } = project;
  return (
    <Screen avoidKeyboard header={<Header title={NEW_PROJECT_COPY.title} onBack={project.nav.back} />}>
      <PillTabs options={project.modes} value={project.mode} onChange={project.selectMode} testID="new-project-mode" />
      <ProjectForm
        clone={project.mode === "clone"}
        draft={form.draft}
        errors={form.errors}
        locationHint={form.locationHint}
        submitLabel={form.submitLabel}
        submitting={form.submitting}
        error={form.error}
        onChange={form.setField}
        onSubmit={form.submit}
      />
    </Screen>
  );
};

export default NewProjectForm;
