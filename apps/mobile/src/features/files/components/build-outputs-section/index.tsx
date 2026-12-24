import { PackageIcon, WarningIcon } from "phosphor-react-native";

import ChoiceTabs from "@/features/sandbox/components/choice-tabs";
import EmptyState from "@/components/ui/empty-state";
import ListSection from "@/components/ui/list-section";
import Notice from "@/components/ui/notice";
import { SkeletonRows } from "@/components/ui/skeleton";

import type { useBuildOutputs } from "../../hooks/use-build-outputs";
import { FILES_COPY } from "../../utils/content";
import { buildOutputKey } from "../../utils/build-outputs";
import BuildOutputCard from "../build-output-card";

export type BuildOutputsSectionProps = {
  builds: ReturnType<typeof useBuildOutputs>;
  projectName: (projectId: string) => string | null;
};

const BuildOutputsSection = ({ builds, projectName }: BuildOutputsSectionProps) => {
  if (builds.loading) return <SkeletonRows count={3} />;
  if (builds.error) {
    return <Notice tone="danger" icon={WarningIcon} title={FILES_COPY.outputsFailed} message={builds.error} actionLabel={FILES_COPY.retry} onAction={builds.retry} />;
  }
  if (builds.total === 0) {
    return (
      <EmptyState
        icon={PackageIcon}
        title={FILES_COPY.outputsEmptyTitle}
        message={FILES_COPY.outputsEmptyMessage}
      />
    );
  }

  return (
    <>
      {builds.downloadError ? <Notice tone="danger" icon={WarningIcon} message={builds.downloadError} /> : null}
      {builds.projectOptions.length > 0 ? (
        <ChoiceTabs
          compact
          options={builds.projectOptions}
          selectedId={builds.projectId}
          onSelect={builds.selectProject}
        />
      ) : null}
      <ListSection variant="plain"
        title={FILES_COPY.outputsTitle}
        testID="build-outputs-list"
        empty={<EmptyState compact title={FILES_COPY.outputsNoMatches} actionLabel={FILES_COPY.outputsShowAll} onAction={builds.clearFilters} />}
      >
        {builds.outputs.map((output) => (
          <BuildOutputCard
            key={buildOutputKey(output)}
            output={output}
            project={projectName(output.projectId)}
            local={builds.localStatus(output)}
            onDownload={() => builds.download(output)}
            onShare={() => builds.share(output)}
          />
        ))}
      </ListSection>
    </>
  );
};

export default BuildOutputsSection;
