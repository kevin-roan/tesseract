import type { Project } from "@tesseract/protocol";
import { AccentPicker } from "../../../components/AccentPicker";
import { FieldGroup, FormDialog } from "../../../components/FormDialog";
import { COLOR_DIALOG_WIDTH, PROJECTS_ICONS, PROJECTS_ROOT } from "../../../features/projects/constants";
import { useSetProjectColor } from "../../../features/projects/hooks/use-set-project-color";
import { COLOR_LABELS, RENAME_LABELS } from "../../../features/projects/labels";

export interface ProjectColorDialogProps {
  open: boolean;
  project: Project;
  onUpdated?(project: Project): void;
  onClose(): void;
}

export function ProjectColorDialog({ open, project, onUpdated, onClose }: ProjectColorDialogProps) {
  const { setColor, busy } = useSetProjectColor(onUpdated);
  const name = project.name || project.id;
  return (
    <FormDialog
      open={open}
      title={COLOR_LABELS.title}
      subtitle={project.runtime === "host" ? project.path : RENAME_LABELS.subtitle(PROJECTS_ROOT, project.id)}
      context={{ label: name, icon: PROJECTS_ICONS.project }}
      width={COLOR_DIALOG_WIDTH}
      submitLabel={COLOR_LABELS.done}
      cancelLabel={RENAME_LABELS.cancel}
      onSubmit={onClose}
      onClose={onClose}
      busy={busy}
    >
      <FieldGroup description={COLOR_LABELS.hint}>
        <AccentPicker
          value={project.color ?? null}
          disabled={busy}
          onChange={(color) => void setColor(project, color)}
          labels={{ group: COLOR_LABELS.group, none: COLOR_LABELS.none, custom: COLOR_LABELS.custom }}
        />
      </FieldGroup>
    </FormDialog>
  );
}
