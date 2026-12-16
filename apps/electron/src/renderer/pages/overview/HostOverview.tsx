import { AnimatePresence, motion } from "motion/react";
import { ActionButton } from "../../components/ActionButton";
import { KeyValueList } from "../../components/KeyValueList";
import { Notice } from "../../components/Notice";
import { OVERVIEW_GAP, PageBody } from "../../components/PageBody";
import { Section } from "../../components/Section";
import { useHostOverview } from "../../features/overview/hooks/use-host-overview";
import { HOST_OVERVIEW_LABELS as L, OVERVIEW_LABELS, SECTION_LABELS } from "../../features/overview/labels";
import { reveal } from "../../theme/motion";
import { ActivityList } from "./ActivityList";
import { OverviewHeader } from "./OverviewHeader";
import { ResourceGrid } from "./ResourceGrid";
import styles from "./Overview.module.css";

/** Overview without the sandbox feature: the host controller of this computer, its phones, Claude and recent chats. */
export function HostOverview() {
  const overview = useHostOverview();
  const { notice } = overview;
  return (
    <PageBody gap={OVERVIEW_GAP} label={OVERVIEW_LABELS.title}>
      <OverviewHeader title={L.title} meta={null} badge={overview.badge} onRefresh={overview.refresh} />
      <AnimatePresence initial={false}>
        {notice ? (
          <motion.div key="attention" className={styles.notice} variants={reveal} initial="initial" animate="animate" exit="exit">
            <Notice title={notice.title} message={notice.message} tone={notice.tone} actionLabel={notice.actionLabel} onAction={overview.openInbox} />
          </motion.div>
        ) : null}
      </AnimatePresence>
      <Section title={L.controller} variant="overview" className={styles.section} trailing={<ActionButton size="sm" icon="smartphone" label={L.pair} onClick={overview.pair} />}>
        <KeyValueList rows={overview.controller} flat />
      </Section>
      <div className={styles.columns}>
        <Section
          title={L.phones}
          variant="overview"
          className={styles.section}
          loading={overview.devicesLoading}
          empty={!overview.devices?.length}
          emptyLabel={overview.devicesFailed ? L.phonesUnavailable : L.phonesEmpty}
        >
          <KeyValueList rows={overview.devices ?? []} flat />
        </Section>
        <Section
          title={L.claude}
          variant="overview"
          className={styles.section}
          loading={overview.claude === null}
          empty={overview.claude?.length === 0}
          emptyLabel={L.claudeEmpty}
          actionLabel={L.claudeManage}
          onAction={overview.manageClaude}
        >
          <KeyValueList rows={overview.claude ?? []} flat redactLabels />
        </Section>
      </div>
      <Section title={L.recent} variant="overview" className={styles.section} empty={overview.recent.length === 0} emptyLabel={L.recentEmpty}>
        <ActivityList items={overview.recent} onOpen={overview.openTarget} label={L.recent} />
      </Section>
      {overview.resources ? (
        <Section title={SECTION_LABELS.resources} variant="overview" className={styles.section}>
          <ResourceGrid items={overview.resources} />
        </Section>
      ) : null}
    </PageBody>
  );
}
