import { useMemo } from "react";
import { View } from "react-native";
import { CheckCircleIcon, CloudSlashIcon, DesktopIcon } from "phosphor-react-native";

import Button from "@/components/ui/button";
import ListSection from "@/components/ui/list-section";
import Notice from "@/components/ui/notice";
import Row from "@/components/ui/row";
import { useAppTheme } from "@/hooks/use-app-theme";

import type { SyncBackState } from "../../hooks/use-sync-back";
import { SYNC_ACTIONS } from "../../utils/actions";
import { SYNC_COPY } from "../../utils/sync";
import SyncConfirmSheet from "../sync-confirm-sheet";
import SyncFileRow from "../sync-file-row";
import SyncRequestRow from "../sync-request-row";
import createStyles from "./styles";

export type SyncSectionProps = {
  sync: SyncBackState;
};

const SyncSection = ({ sync }: SyncSectionProps) => {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  return (
    <ListSection variant="plain" loading={sync.loading} testID="project-sync">
      <View style={styles.stack}>
        {sync.loadError ? (
          <Notice tone="danger" message={sync.loadError} />
        ) : null}
        {sync.actionError && !sync.sheetOpen ? (
          <Notice tone="danger" message={sync.actionError} />
        ) : null}
        {sync.notice ? (
          <Notice {...sync.notice} onDismiss={sync.dismissNotice} />
        ) : null}

        {sync.host ? (
          <>
            <ListSection>
              <Row icon={DesktopIcon} title={SYNC_COPY.host} subtitle={sync.host} />
            </ListSection>
          </>
        ) : null}

        {sync.empty === "never-pushed" ? (
          <>
            <ListSection>
              <Row icon={CloudSlashIcon} title={SYNC_COPY.notPushed} subtitle={SYNC_COPY.neverPushed} />
            </ListSection>
          </>
        ) : null}

        {sync.empty === "up-to-date" ? (
          <>
            <ListSection>
              <Row icon={CheckCircleIcon} title={SYNC_COPY.upToDate} />
            </ListSection>
          </>
        ) : null}

        {sync.files.length > 0 ? (
          <>
            <ListSection title={sync.summary} testID="sync-files">
              {sync.files.map((change) => (
                <SyncFileRow key={change.path} change={change} />
              ))}
              {sync.hiddenFilesLabel ? <Row title={sync.hiddenFilesLabel} /> : null}
              {sync.fileToggleLabel ? <Row title={sync.fileToggleLabel} onPress={sync.toggleExpanded} /> : null}
            </ListSection>
          </>
        ) : null}

        {sync.empty === null && !sync.loadError ? (
          <Button
              label={SYNC_ACTIONS.pull.label}
              icon={SYNC_ACTIONS.pull.icon}
              onPress={() => sync.openSheet("pull")}
              disabled={!sync.canSync}
              loading={sync.syncing}
              stretch
            />
        ) : null}

        {!sync.loading && !sync.loadError ? (
          <>
            <ListSection testID="sync-actions">
              {sync.actions.map((action) => (
                <Row
                  key={action.id}
                  icon={action.icon}
                  title={action.label}
                  subtitle={action.detail}
                  destructive={action.tone === "danger"}
                  disabled={action.disabled}
                  onPress={action.onPress}
                  testID={`sync-action-${action.id}`}
                />
              ))}
            </ListSection>
          </>
        ) : null}

        {sync.requests.length > 0 ? (
          <>
            <ListSection title={SYNC_COPY.recent}>
              {sync.requests.map(({ id, view }) => (
                <SyncRequestRow
                  key={id}
                  view={view}
                  onCancel={() => sync.cancel(id)}
                  cancelling={sync.cancellingId === id}
                  testID={`sync-request-${id}`}
                />
              ))}
            </ListSection>
          </>
        ) : null}
      </View>

      <SyncConfirmSheet
        visible={sync.sheetOpen}
        view={sync.sheet}
        selected={sync.selected}
        onToggleFile={sync.toggleFile}
        force={sync.force}
        onForceChange={sync.setForce}
        onConfirm={sync.submit}
        onClose={sync.closeSheet}
        submitting={sync.submitting}
        disabled={!sync.canSubmit}
        error={sync.actionError}
      />
    </ListSection>
  );
};

export default SyncSection;
