import { useScopedClient } from "../../../app/data";
import { BrainChip } from "../../../components/BrainChip";
import type { BrainDraft } from "../../../features/brain/hooks/use-brain-draft";
import { useOpenBrain } from "../../../features/brain/hooks/use-open-brain";
import { BRAIN_MENU_LABELS } from "../../../features/brain/labels";
import type { BrainPick } from "../../../features/brain/types";
import styles from "./Brain.module.css";

/** The contexts a composer sends with its next message. */
export function BrainDrafts({ draft }: { draft: BrainDraft }) {
  const open = useOpenBrain();
  if (!draft.hasItems) return null;
  return (
    <div className={styles.chips} role="group" aria-label={BRAIN_MENU_LABELS.tray}>
      {draft.picks.map(({ id, title, problem }) => (
        <BrainChip key={id} title={title} problem={problem} onOpen={() => open(id)} onRemove={() => draft.remove(id)} />
      ))}
    </div>
  );
}

/** The contexts a message carried. */
export function BrainChips({ contexts }: { contexts: readonly BrainPick[] | undefined }) {
  return contexts?.length ? <BrainChipRow contexts={contexts} /> : null;
}

function BrainChipRow({ contexts }: { contexts: readonly BrainPick[] }) {
  const scoped = useScopedClient() !== null;
  const open = useOpenBrain();
  return (
    <div className={styles.chips} role="group" aria-label={BRAIN_MENU_LABELS.contexts}>
      {contexts.map(({ id, title }) => (
        <BrainChip key={id} title={title} onOpen={scoped ? undefined : () => open(id)} />
      ))}
    </div>
  );
}
