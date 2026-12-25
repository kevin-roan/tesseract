import type { Verdict } from "@tesseract/protocol";
import { useMemo } from "react";
import { ActionButton } from "../../components/ActionButton";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { EmptyState } from "../../components/EmptyState";
import { ListGroup } from "../../components/GroupBand";
import { PageBody } from "../../components/PageBody";
import { useForkLookup } from "../../features/agents/hooks/use-fork-lookup";
import { VERDICT_ICON, VERDICTS_MAX_WIDTH } from "../../features/verdicts/constants";
import { useVerdictsPage, type VerdictsPageModel } from "../../features/verdicts/hooks/use-verdicts-page";
import { VERDICTS_LABELS as L } from "../../features/verdicts/labels";
import { usePageHeader } from "../../shell/header-store";
import { HeaderActions } from "../projects/HeaderActions";
import { VerdictCard } from "./VerdictCard";
import styles from "./VerdictsPage.module.css";

function VerdictsState({ page }: { page: VerdictsPageModel }) {
  if (page.status === "error") return <EmptyState title={L.errorTitle} message={page.error} icon="failed" actionLabel={L.retry} onAction={page.refresh} />;
  if (page.status === "loading") return <EmptyState title={L.loading} loading icon={null} />;
  return <EmptyState title={L.empty.title} message={L.empty.message} icon={VERDICT_ICON} actionLabel={L.newVerdict} onAction={page.create} />;
}

function VerdictGroup({ title, verdicts, page }: { title: string; verdicts: readonly Verdict[]; page: VerdictsPageModel }) {
  const forkOf = useForkLookup();
  if (verdicts.length === 0) return null;
  return (
    <ListGroup title={title} count={verdicts.length}>
      <div className={styles.cards} role="list" aria-label={title}>
        {verdicts.map((verdict) => (
          <VerdictCard
            key={verdict.id}
            verdict={verdict}
            expanded={page.expandedIds.has(verdict.id)}
            focused={page.focusId === verdict.id}
            forkOf={forkOf}
            onToggle={page.toggleExpanded}
            onOpenChat={page.openChat}
            onRunNow={page.runNow}
            onRetryChats={page.retryChats}
            onCancel={page.cancel}
            onChooseAgent={page.chooseAgent}
            onEdit={page.edit}
            onDelete={page.requestDelete}
          />
        ))}
      </div>
    </ListGroup>
  );
}

export default function VerdictsPage() {
  const page = useVerdictsPage();
  const { create, refresh } = page;
  const actions = useMemo(
    () => (
      <>
        <ActionButton size="sm" variant="flat" icon="add" label={L.newVerdict} onClick={create} />
        <HeaderActions items={[{ id: "refresh", icon: "refresh", label: L.refresh, onClick: refresh }]} />
      </>
    ),
    [create, refresh],
  );
  usePageHeader({ title: L.title, actions });
  return (
    <>
      {page.status === "content" ? (
        <PageBody label={L.listLabel} maxWidth={VERDICTS_MAX_WIDTH}>
          <VerdictGroup title={L.sections.active} verdicts={page.groups.active} page={page} />
          <VerdictGroup title={L.sections.finished} verdicts={page.groups.finished} page={page} />
        </PageBody>
      ) : (
        <div className={styles.state}>
          <VerdictsState page={page} />
        </div>
      )}
      <ConfirmDialog
        open={page.pendingDelete !== null}
        heading={L.deleteConfirm.heading(page.pendingDelete?.name ?? "")}
        body={L.deleteConfirm.body}
        confirmLabel={L.deleteConfirm.confirm}
        cancelLabel={L.deleteConfirm.cancel}
        onConfirm={page.confirmDelete}
        onClose={page.closeDelete}
      />
    </>
  );
}
