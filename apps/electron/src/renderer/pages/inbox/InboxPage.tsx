import { useMemo } from "react";
import { ActionButton } from "../../components/ActionButton";
import { EmptyState } from "../../components/EmptyState";
import { ListGroup } from "../../components/GroupBand";
import { KeyedList } from "../../components/KeyedList";
import { ListToolbar } from "../../components/ListToolbar";
import { PageBody } from "../../components/PageBody";
import { SkeletonRows } from "../../components/Skeleton";
import { Text } from "../../components/Text";
import { INBOX_ICON, INBOX_MAX_WIDTH, INBOX_SKELETON_ROWS } from "../../features/inbox/constants";
import { useInboxPage, type InboxPageModel } from "../../features/inbox/hooks/use-inbox-page";
import { INBOX_LABELS as L } from "../../features/inbox/labels";
import { usePageHeader } from "../../shell/header-store";
import { FilterMenu } from "../overview/chats/FilterMenu";
import { HeaderActions } from "../projects/HeaderActions";
import { SessionTranscriptDialog } from "../projects/tabs/conversations/SessionTranscriptDialog";
import { InboxRow } from "./InboxRow";
import styles from "./InboxPage.module.css";

function InboxState({ page }: { page: InboxPageModel }) {
  if (page.status === "error") return <EmptyState title={L.failed} message={page.error} icon="failed" actionLabel={L.retry} onAction={page.refresh} />;
  if (page.status === "disconnected") {
    return <EmptyState title={L.disconnectedTitle} message={L.disconnectedMessage} icon="connection" actionLabel={L.connect} onAction={page.connect} />;
  }
  return <EmptyState title={L.emptyTitle} message={L.emptyMessage} icon={INBOX_ICON} />;
}

function InboxToolbar({ page }: { page: InboxPageModel }) {
  if (!page.summary && page.projectOptions.length === 0) return null;
  return (
    <ListToolbar
      label={L.title}
      start={
        <Text variant="body" color="text-secondary">
          {page.summary}
        </Text>
      }
      end={
        page.projectOptions.length > 0 ? (
          <FilterMenu options={page.projectOptions} value={page.project} onChange={page.setProject} label={L.project} icon="project" active={page.filtered} redact />
        ) : null
      }
    />
  );
}

function InboxSections({ page }: { page: InboxPageModel }) {
  return page.sections.map((section) => (
    <ListGroup key={section.id} title={section.title} count={section.rows.length}>
      <KeyedList
        divided
        label={section.title}
        items={section.rows}
        getKey={(row) => row.item.id}
        renderItem={(row) => <InboxRow row={row} onOpen={page.open} onMarkRead={page.markRead} />}
      />
    </ListGroup>
  ));
}

export default function InboxPage() {
  const page = useInboxPage();
  const { hasUnread, markAllRead, refresh } = page;
  const actions = useMemo(
    () => (
      <>
        {hasUnread ? <ActionButton size="sm" variant="flat" icon="status-done-all" label={L.markAllRead} onClick={markAllRead} /> : null}
        <HeaderActions items={[{ id: "refresh", icon: "refresh", label: L.refresh, onClick: refresh }]} />
      </>
    ),
    [hasUnread, markAllRead, refresh],
  );
  usePageHeader({ title: L.title, actions });
  return (
    <>
      {page.status === "content" || page.status === "loading" ? (
        <PageBody label={L.listLabel} maxWidth={INBOX_MAX_WIDTH}>
          {page.status === "loading" ? (
            <SkeletonRows rows={INBOX_SKELETON_ROWS} label={L.loading} />
          ) : (
            <>
              <InboxToolbar page={page} />
              <InboxSections page={page} />
            </>
          )}
        </PageBody>
      ) : (
        <div className={styles.state}>
          <InboxState page={page} />
        </div>
      )}
      {page.transcript ? <SessionTranscriptDialog session={page.transcript} onClose={page.closeTranscript} /> : null}
    </>
  );
}
