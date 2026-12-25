import { TrayIcon } from "phosphor-react-native";

import EmptyState from "@/components/ui/empty-state";
import Header from "@/components/ui/header";
import ListSection from "@/components/ui/list-section";
import Notice from "@/components/ui/notice";
import PillTabs from "@/components/ui/pill-tabs";
import Screen from "@/components/ui/screen";
import { SkeletonRows } from "@/components/ui/skeleton";
import InboxRow from "@/features/inbox/components/inbox-row";
import { useInboxScreen } from "@/features/inbox/hooks/use-inbox-screen";
import { INBOX_COPY, inboxSubtitle } from "@/features/inbox/utils/content";

export default function InboxScreen() {
  const inbox = useInboxScreen();

  return (
    <Screen
      refreshing={inbox.refreshing}
      onRefresh={inbox.paired ? inbox.refresh : undefined}
      header={
        <Header
          title={INBOX_COPY.title}
          subtitle={inboxSubtitle(inbox.attentionCount, inbox.unreadCount)}
          onBack={inbox.back}
          actions={inbox.headerActions}
        />
      }
    >
      {!inbox.hydrated || inbox.loading ? (
        <SkeletonRows count={5} />
      ) : !inbox.paired ? (
        <EmptyState
          icon={TrayIcon}
          title={INBOX_COPY.unpairedTitle}
          message={INBOX_COPY.unpairedMessage}
          actionLabel={INBOX_COPY.pair}
          onAction={inbox.pair}
        />
      ) : inbox.error ? (
        <Notice tone="danger" title={INBOX_COPY.failed} message={inbox.error} actionLabel={INBOX_COPY.retry} onAction={inbox.retry} />
      ) : inbox.sections.length === 0 ? (
        <EmptyState icon={TrayIcon} title={INBOX_COPY.emptyTitle} message={INBOX_COPY.emptyMessage} />
      ) : (
        <>
          {inbox.projectOptions.length > 0 ? (
            <PillTabs options={inbox.projectOptions} value={inbox.projectFilter} onChange={inbox.selectProject} testID="inbox-projects" />
          ) : null}
          {inbox.markError ? <Notice tone="danger" message={inbox.markError} /> : null}
          {inbox.sections.map((section) => (
            <ListSection key={section.id} variant="plain" title={section.title} testID={`inbox-section-${section.id}`}>
              {section.items.map((item) => (
                <InboxRow
                  key={item.id}
                  item={item}
                  title={inbox.titleOf(item)}
                  fork={inbox.forkOf(item)}
                  project={inbox.projectName(item.projectId)}
                  framework={inbox.frameworkOf(item.projectId)}
                  onPress={inbox.open}
                  onLongPress={inbox.markOne}
                />
              ))}
            </ListSection>
          ))}
        </>
      )}
    </Screen>
  );
}
