import { PROVIDER_DRIVERS, type AgentKind } from "@tesseract/protocol";
import { useId } from "react";
import { EntryRow } from "../../../components/PreferenceRows";
import { TextArea } from "../../../components/TextArea";
import { LAUNCH_ARGS_ROWS } from "./constants";
import styles from "./editor/Editor.module.css";
import { RUNTIME_LABELS as L } from "./labels";
import type { RuntimeDraft } from "./model";

export interface RuntimeFieldsProps {
  agent: AgentKind;
  values: RuntimeDraft;
  /** The CLI in use when no path is set. */
  resolvedPath?: string | null;
  onChange(patch: Partial<RuntimeDraft>): void;
  onSubmit?(): void;
}

export function RuntimeFields({ agent, values, resolvedPath, onChange, onSubmit }: RuntimeFieldsProps) {
  const { configFields, command, homeEnv } = PROVIDER_DRIVERS[agent];
  const argsId = useId();
  const has = (field: keyof RuntimeDraft) => configFields.includes(field);
  return (
    <>
      {has("binaryPath") ? (
        <EntryRow
          title={L.binaryPath}
          subtitle={L.binaryPathHint}
          mono
          placeholder={resolvedPath ?? command}
          value={values.binaryPath}
          onChange={(binaryPath) => onChange({ binaryPath })}
          onActivate={onSubmit}
        />
      ) : null}
      {has("homePath") ? (
        <EntryRow
          title={L.homePath}
          subtitle={L.homePathHint(homeEnv)}
          mono
          placeholder={L.homePathPlaceholder}
          value={values.homePath}
          onChange={(homePath) => onChange({ homePath })}
          onActivate={onSubmit}
        />
      ) : null}
      {has("launchArgs") ? (
        <div className={styles.block} data-setting-row="">
          <label htmlFor={argsId} className={styles.blockTitle} data-setting-title="">
            {L.launchArgs}
          </label>
          <TextArea
            id={argsId}
            aria-describedby={`${argsId}-hint`}
            mono
            rows={LAUNCH_ARGS_ROWS}
            value={values.launchArgs}
            onChange={(launchArgs) => onChange({ launchArgs })}
          />
          <span id={`${argsId}-hint`} className={styles.hint}>
            {L.launchArgsHint}
          </span>
        </div>
      ) : null}
    </>
  );
}
