import type { Project } from "@tesseract/protocol";
import { useId } from "react";
import { ChoiceDropdown } from "../../../components/ChoiceDropdown";
import { FormEntry } from "../../../components/FormDialog";
import { Icon } from "../../../components/Icon";
import { IconButton } from "../../../components/IconButton";
import { Text } from "../../../components/Text";
import { useAgentChoice } from "../../../features/agents/hooks/use-agent-choice";
import { MODE_OPTIONS } from "../../../features/agents/model";
import { PRESET_ICONS } from "../../../features/verdicts/constants";
import { VERDICT_FORM_LABELS as L } from "../../../features/verdicts/labels";
import { buildTargetChoices, PROFILE_CHOICES } from "../../../features/verdicts/model";
import type { ActionDraft, ActionPreset } from "../../../features/verdicts/types";
import { ChoicePickers } from "../../agents/shared/ChoicePickers";
import styles from "./VerdictDialog.module.css";

export interface ActionDraftRowProps {
  draft: ActionDraft;
  index: number;
  count: number;
  project: Project | null;
  suggestions: readonly string[];
  error?: string;
  onPatch(key: string, patch: Partial<ActionDraft>): void;
  onMove(index: number, delta: number): void;
  onRemove(key: string): void;
}

function draftPreset(draft: ActionDraft): ActionPreset {
  return draft.kind === "git" ? draft.action : draft.kind;
}

function PromptChoice({ draft, onPatch }: { draft: Extract<ActionDraft, { kind: "prompt" }>; onPatch: ActionDraftRowProps["onPatch"] }) {
  const state = useAgentChoice(draft.choice, (choice) => onPatch(draft.key, { choice }));
  return <ChoicePickers state={state} />;
}

function DraftEditor({ draft, project, suggestions, error, onPatch }: Pick<ActionDraftRowProps, "draft" | "project" | "suggestions" | "error" | "onPatch">) {
  const listId = useId();
  switch (draft.kind) {
    case "git":
      return draft.action === "commit" ? (
        <FormEntry
          placeholder={L.commitMessage}
          aria-label={L.commitMessage}
          value={draft.message}
          onChange={(event) => onPatch(draft.key, { message: event.target.value })}
        />
      ) : null;
    case "build": {
      const targets = buildTargetChoices(project);
      if (targets.length === 0) {
        return (
          <Text variant="caption" color="text-tertiary">
            {project ? L.noBuildTargets : L.buildNeedsProject}
          </Text>
        );
      }
      return (
        <div className={styles.inline}>
          <ChoiceDropdown ariaLabel={L.buildTarget} options={targets} value={draft.target} onChange={(target) => onPatch(draft.key, { target })} />
          <ChoiceDropdown ariaLabel={L.buildProfile} options={PROFILE_CHOICES} value={draft.profile} onChange={(profile) => onPatch(draft.key, { profile })} />
        </div>
      );
    }
    case "command":
      return (
        <>
          <FormEntry
            monospace
            error={Boolean(error)}
            placeholder={L.command}
            aria-label={L.command}
            list={suggestions.length > 0 ? listId : undefined}
            value={draft.command}
            onChange={(event) => onPatch(draft.key, { command: event.target.value })}
          />
          {suggestions.length > 0 ? (
            <datalist id={listId}>
              {suggestions.map((suggestion) => (
                <option key={suggestion} value={suggestion} />
              ))}
            </datalist>
          ) : null}
        </>
      );
    case "prompt":
      return (
        <>
          <FormEntry
            error={Boolean(error)}
            placeholder={L.prompt}
            aria-label={L.prompt}
            value={draft.prompt}
            onChange={(event) => onPatch(draft.key, { prompt: event.target.value })}
          />
          <div className={styles.inline}>
            <ChoiceDropdown options={MODE_OPTIONS} value={draft.mode} onChange={(mode) => onPatch(draft.key, { mode })} />
            <PromptChoice draft={draft} onPatch={onPatch} />
          </div>
        </>
      );
  }
}

export function ActionDraftRow({ draft, index, count, project, suggestions, error, onPatch, onMove, onRemove }: ActionDraftRowProps) {
  const preset = draftPreset(draft);
  return (
    <div className={styles.action} data-invalid={error ? true : undefined}>
      <div className={styles.actionHeader}>
        <Text variant="caption" color="text-secondary" tabular className={styles.actionIndex}>
          {index + 1}
        </Text>
        <Icon name={PRESET_ICONS[preset]} />
        <Text variant="label" className={styles.grow}>
          {L.presets[preset]}
        </Text>
        <IconButton icon="caret-down" iconSize={14} size={22} label={L.moveUp} disabled={index === 0} onClick={() => onMove(index, -1)} className={styles.flip} />
        <IconButton icon="caret-down" iconSize={14} size={22} label={L.moveDown} disabled={index >= count - 1} onClick={() => onMove(index, 1)} />
        <IconButton icon="close" iconSize={14} size={22} label={L.removeAction} onClick={() => onRemove(draft.key)} />
      </div>
      <DraftEditor draft={draft} project={project} suggestions={suggestions} error={error} onPatch={onPatch} />
      {error ? (
        <Text variant="caption" color="danger">
          {error}
        </Text>
      ) : null}
    </div>
  );
}
