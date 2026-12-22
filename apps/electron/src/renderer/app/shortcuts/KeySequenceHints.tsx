import { Kbd } from "../../components/Kbd";
import { Text } from "../../components/Text";
import { SHORTCUT_LABELS } from "./labels";
import { useKeySequenceHints } from "./use-key-sequence-hints";
import styles from "./KeySequenceHints.module.css";

/** Shows the keys that can follow while a sequence such as the prefix waits for its next key. */
export function KeySequenceHints() {
  const { strokes, hints } = useKeySequenceHints();
  if (strokes.length === 0) return null;
  return (
    <div className={styles.panel} role="status" aria-label={SHORTCUT_LABELS.hints}>
      <Kbd keys={strokes.join(" ")} />
      {hints.length > 0 ? (
        <ul className={styles.list}>
          {hints.map((hint) => (
            <li key={`${hint.id}:${hint.keys}`} className={styles.hint}>
              <Kbd keys={hint.keys} size="sm" className={styles.keys} />
              <Text variant="label" color="text-secondary" className={styles.title}>
                {hint.title}
              </Text>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
