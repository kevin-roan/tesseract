import { FLOATING_CHAT_LABELS } from "./labels";
import { QuickRunCard } from "./QuickRunCard";
import { useQuickRuns } from "./use-quick-runs";
import { useRunPreview } from "./use-run-preview";
import styles from "./QuickRuns.module.css";

export function QuickRunList() {
  const { items, machine, open, settle } = useQuickRuns();
  const preview = useRunPreview();
  return (
    <ul className={styles.list} aria-label={FLOATING_CHAT_LABELS.runs}>
      {items.map(({ key, chat, agent }) => (
        <li key={key} onPointerEnter={() => preview.show(chat.id)} onPointerLeave={preview.hide}>
          <QuickRunCard
            chat={chat}
            agent={agent}
            machine={machine}
            onOpen={() => {
              preview.hide();
              open(chat.id);
            }}
            onSettle={() => {
              preview.hide();
              settle(key);
            }}
          />
        </li>
      ))}
    </ul>
  );
}
