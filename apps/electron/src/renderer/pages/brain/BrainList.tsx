import type { BrainContext } from "@tesseract/protocol";
import { useMemo } from "react";
import { ActionButton } from "../../components/ActionButton";
import { EmptyState } from "../../components/EmptyState";
import { ListGroup } from "../../components/GroupBand";
import { PageBody } from "../../components/PageBody";
import { RecordRow } from "../../components/RecordRow";
import { SearchField } from "../../components/SearchField";
import { BRAIN_ICON, BRAIN_MAX_WIDTH } from "../../features/brain/constants";
import { useBrainList, type BrainListModel } from "../../features/brain/hooks/use-brain-page";
import { BRAIN_LABELS as L } from "../../features/brain/labels";
import { canRefresh, hasText, rowStatus, rowSubtitle } from "../../features/brain/model";
import { formatRelativeTime } from "../../features/projects/format";
import { usePageHeader } from "../../shell/header-store";
import { HeaderActions } from "../projects/HeaderActions";
import { DeleteContextDialog } from "./DeleteContextDialog";
import styles from "./Brain.module.css";

function BrainListState({ list }: { list: BrainListModel }) {
  if (list.status === "error") return <EmptyState title={L.errorTitle} message={list.error} icon="failed" actionLabel={L.retry} onAction={list.refresh} />;
  if (list.status === "loading") return <EmptyState title={L.loading} loading icon={null} />;
  return <EmptyState title={L.empty.title} message={L.empty.message} icon={BRAIN_ICON} actionLabel={L.newContext} onAction={list.create} />;
}

function ContextRow({ context, list }: { context: BrainContext; list: BrainListModel }) {
  const { commands } = list;
  return (
    <RecordRow
      redact
      title={context.title}
      subtitle={rowSubtitle(context)}
      icon={BRAIN_ICON}
      status={rowStatus(context)}
      meta={list.unsaved(context.id) ? L.unsaved : formatRelativeTime(context.updatedAt)}
      onActivate={() => list.open(context.id)}
      actions={[
        ...(hasText(context) ? [{ id: "chat", icon: "compose" as const, label: L.startChat, onActivate: () => commands.startChat(context) }] : []),
        ...(canRefresh(context) ? [{ id: "update", icon: "refresh" as const, label: L.updateFromChat, onActivate: () => commands.update(context) }] : []),
        { id: "delete", icon: "delete" as const, label: L.delete, destructive: true, onActivate: () => commands.requestDelete(context) },
      ]}
    />
  );
}

export function BrainList() {
  const list = useBrainList();
  const { create, refresh, query, setQuery } = list;
  const actions = useMemo(
    () => (
      <>
        <ActionButton size="sm" variant="flat" icon="add" label={L.newContext} onClick={create} />
        <HeaderActions items={[{ id: "refresh", icon: "refresh", label: L.refresh, onClick: refresh }]} />
      </>
    ),
    [create, refresh],
  );
  usePageHeader({ title: L.heading, actions });
  return (
    <>
      {list.status === "content" ? (
        <PageBody label={L.listLabel} maxWidth={BRAIN_MAX_WIDTH}>
          <SearchField value={query} onChange={setQuery} placeholder={L.search} />
          {list.groups.length === 0 ? <EmptyState title={L.noMatches(query.trim())} icon="search" /> : null}
          {list.groups.map((group) => (
            <ListGroup key={group.projectId ?? ""} title={group.title} count={group.contexts.length} redactTitle={group.projectId !== null}>
              {group.contexts.map((context) => (
                <ContextRow key={context.id} context={context} list={list} />
              ))}
            </ListGroup>
          ))}
        </PageBody>
      ) : (
        <div className={styles.state}>
          <BrainListState list={list} />
        </div>
      )}
      <DeleteContextDialog deletion={list.commands.deletion} />
    </>
  );
}
