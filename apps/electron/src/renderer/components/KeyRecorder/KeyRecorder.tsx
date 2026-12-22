import { useId } from "react";
import { IconButton } from "../IconButton";
import { Kbd } from "../Kbd";
import { Text } from "../Text";
import { KEY_RECORDER_LABELS as L } from "./labels";
import { useKeyRecorder, type KeyRecorderOptions } from "./use-key-recorder";
import styles from "./KeyRecorder.module.css";

export interface KeyRecorderProps extends KeyRecorderOptions {
  label: string;
  onType?(): void;
}

/** Records key presses while it has the focus; nothing else in the app sees them. */
export function KeyRecorder({ label, onType, ...options }: KeyRecorderProps) {
  const recorder = useKeyRecorder(options);
  const noteId = useId();
  return (
    <div ref={recorder.rootRef} className={styles.recorder} onBlur={recorder.onBlur}>
      <div className={styles.controls}>
        <div ref={recorder.surfaceRef} role="textbox" aria-readonly aria-label={L.surface(label)} aria-describedby={noteId} tabIndex={0} className={styles.surface}>
          {recorder.strokes.length > 0 ? (
            <Kbd keys={recorder.strokes.join(" ")} />
          ) : (
            <Text variant="caption" color="text-tertiary">
              {L.prompt}
            </Text>
          )}
        </div>
        {onType ? <IconButton icon="rename" label={L.type} size={24} onClick={onType} /> : null}
        <IconButton icon="check" label={L.save} size={24} disabled={recorder.strokes.length === 0} onClick={recorder.confirm} />
        <IconButton icon="close" label={L.cancel} size={24} onClick={options.onCancel} />
      </div>
      <span id={noteId} role={recorder.error ? "alert" : undefined}>
        <Text variant="caption" color={recorder.error ? "danger" : "text-tertiary"} wrap lines={null}>
          {recorder.error ?? L.hint}
        </Text>
      </span>
    </div>
  );
}
