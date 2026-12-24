import { CheckCircleIcon, FilesIcon, WarningIcon } from "phosphor-react-native";

import ChoiceTabs from "@/features/sandbox/components/choice-tabs";
import EmptyState from "@/components/ui/empty-state";
import Header from "@/components/ui/header";
import ListSection from "@/components/ui/list-section";
import Notice from "@/components/ui/notice";
import PillTabs from "@/components/ui/pill-tabs";
import Screen from "@/components/ui/screen";
import { SkeletonRows } from "@/components/ui/skeleton";
import BuildOutputsSection from "@/features/files/components/build-outputs-section";
import FileCard from "@/features/files/components/file-card";
import ReceivedFilesSection from "@/features/files/components/received-files-section";
import TaildropSheet from "@/features/files/components/taildrop-sheet";
import { FILES_COPY } from "@/features/files/utils/content";
import { useFilesScreen } from "@/features/files/hooks/use-files-screen";

export default function FilesScreen() {
  const screen = useFilesScreen();

  return (
    <Screen
      dense
      refreshing={screen.refreshing}
      onRefresh={screen.paired ? screen.refresh : undefined}
      header={<Header compact title={FILES_COPY.title} subtitle={screen.subtitle} onBack={screen.back} />}
    >
      {!screen.hydrated ? (
        <SkeletonRows count={3} />
      ) : !screen.paired ? (
        <EmptyState
          icon={FilesIcon}
          title={FILES_COPY.unpairedTitle}
          message={FILES_COPY.unpairedMessage}
          actionLabel={FILES_COPY.pair}
          onAction={screen.pair}
        />
      ) : (
        <>
          <PillTabs compact options={screen.viewOptions} value={screen.view} onChange={screen.selectView} />
          {screen.view === "builds" ? (
            <BuildOutputsSection builds={screen.builds} projectName={screen.projectName} />
          ) : screen.loading ? (
            <SkeletonRows count={3} />
          ) : screen.error ? (
            <Notice tone="danger" icon={WarningIcon} title={FILES_COPY.failedTitle} message={screen.error} actionLabel={FILES_COPY.retry} onAction={screen.retry} />
          ) : screen.empty ? (
            <EmptyState
              icon={FilesIcon}
              title={FILES_COPY.emptyTitle}
              message={FILES_COPY.emptyMessage}
            />
          ) : (
            <>
              {screen.downloadError ? <Notice tone="danger" icon={WarningIcon} message={screen.downloadError} /> : null}
              {screen.actionError ? <Notice tone="danger" icon={WarningIcon} message={screen.actionError} /> : null}
              {screen.sentMessage ? <Notice tone="success" icon={CheckCircleIcon} message={screen.sentMessage} /> : null}
              {screen.artifactCount > 0 ? (
                <>
                  <ChoiceTabs
                    compact
                    options={screen.sourceOptions}
                    selectedId={screen.sourceId}
                    onSelect={screen.selectSource}
                  />
                  {screen.projectOptions.length > 0 ? (
                    <ChoiceTabs
                      compact
                      options={screen.projectOptions}
                      selectedId={screen.projectId}
                      onSelect={screen.selectProject}
                    />
                  ) : null}
                </>
              ) : null}
              {screen.showReceived ? <ReceivedFilesSection received={screen.received} /> : null}
              {screen.artifactCount > 0 ? (
                <ListSection variant="plain"
                  title={FILES_COPY.title}
                  testID="files-list"
                  empty={<EmptyState compact title={FILES_COPY.noMatches} actionLabel={FILES_COPY.showAll} onAction={screen.clearFilters} />}
                >
                  {screen.files.map((artifact) => (
                    <FileCard
                      key={artifact.id}
                      artifact={artifact}
                      project={screen.projectName(artifact.projectId)}
                      local={screen.localStatus(artifact)}
                      onDownload={() => screen.download(artifact)}
                      onShare={() => screen.share(artifact)}
                      onTaildrop={screen.taildropAvailable ? () => screen.openTaildrop(artifact) : undefined}
                      onDelete={() => screen.remove(artifact)}
                      deleting={screen.deletingId === artifact.id}
                    />
                  ))}
                </ListSection>
              ) : null}
            </>
          )}
        </>
      )}
      <TaildropSheet
        fileName={screen.sharing?.fileName ?? null}
        targets={screen.targets}
        loading={screen.targetsLoading}
        sendingTargetId={screen.sendingTargetId}
        error={screen.sendError}
        onSelect={screen.sendTo}
        onClose={screen.closeTaildrop}
      />
    </Screen>
  );
}
