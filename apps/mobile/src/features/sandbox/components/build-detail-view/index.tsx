import { useMemo } from "react";
import { View } from "react-native";
import { HammerIcon, SparkleIcon } from "phosphor-react-native";

import Badge from "@/components/ui/badge";
import Button from "@/components/ui/button";
import EmptyState from "@/components/ui/empty-state";
import Header from "@/components/ui/header";
import Notice from "@/components/ui/notice";
import JobProgress from "@/features/sandbox/components/job-progress";
import Screen from "@/components/ui/screen";
import Text from "@/components/ui/text";
import LogView from "@/components/log-view";
import { useAppTheme } from "@/hooks/use-app-theme";

import { useBuildDetail } from "../../hooks/use-build-detail";
import ArtifactCard from "../artifact-card";
import createStyles from "./styles";

export type BuildDetailViewProps = {
  buildId: string;
};

const BuildDetailView = ({ buildId }: BuildDetailViewProps) => {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const detail = useBuildDetail(buildId);
  const { build } = detail;

  return (
    <Screen
      scroll={false}
      header={
        <Header
          title={detail.title}
          subtitle={detail.subtitle}
          onBack={detail.nav.back}
          accessory={
            detail.badge ? (
              <Badge key={detail.badge.label} {...detail.badge} />
            ) : undefined
          }
          actions={detail.headerActions}
        />
      }
    >
      {!build ? (
        detail.error ? (
          <EmptyState
            icon={HammerIcon}
            title="Couldn't load this build"
            message={detail.error}
            actionLabel="Try again"
            onAction={detail.retry}
          />
        ) : (
          <EmptyState loading title="Loading build…" />
        )
      ) : (
        <View style={styles.body}>
          <View style={styles.summary}>
            {detail.meta ? (
              <Text variant="bodySmall" color="textSecondary">
                {detail.meta}
              </Text>
            ) : null}
            {detail.active ? (
              <JobProgress value={build.progress} label="Build progress" />
            ) : null}
            {build.error ? (
              <Notice tone="danger" title="Build failed" message={build.error} />
            ) : null}
            {detail.fix ? (
              <Button
                  label="Fix with AI"
                  icon={SparkleIcon}
                  variant="secondary"
                  size="sm"
                  loading={detail.fix.pending}
                  onPress={detail.fix.run}
                />
            ) : null}
            {detail.fix?.error ? (
              <Notice tone="danger" message={detail.fix.error} />
            ) : null}
            {detail.cancelError ? (
              <Notice tone="danger" message={detail.cancelError} />
            ) : null}
            {detail.downloads.error ? (
              <Notice tone="danger" message={detail.downloads.error} />
            ) : null}
            {build.artifacts.map((artifact, index) => (
              <ArtifactCard key={artifact.id}
                  artifact={artifact}
                  onDownload={() => detail.downloads.download(artifact.id)}
                  downloading={detail.downloads.pendingId === artifact.id}
                />
            ))}
          </View>
          <LogView
            lines={detail.logs.lines}
            emptyLabel={detail.logs.error ?? (detail.active ? "Waiting for output…" : "No log output.")}
          />
        </View>
      )}
    </Screen>
  );
};

export default BuildDetailView;
