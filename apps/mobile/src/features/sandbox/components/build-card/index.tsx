import { HammerIcon } from "phosphor-react-native";
import { isFinalBuildState, type BuildJob } from "@tesseract/protocol";

import JobProgress from "@/features/sandbox/components/job-progress";
import ResourceItem from "@/features/sandbox/components/resource-item";

import { buildMeta, buildSubtitle } from "../../utils/describe";
import { buildTargetLabel } from "../../utils/labels";
import { buildTone, stateLabel } from "../../utils/states";

export type BuildCardProps = {
  build: BuildJob;
  /** Display name of the build's project; the project id stands in when omitted. */
  projectName?: string | null;
  onPress?: () => void;
};

const BuildCard = ({ build, projectName, onPress }: BuildCardProps) => (
  <ResourceItem
    icon={HammerIcon}
    title={buildTargetLabel(build.target)}
    subtitle={buildSubtitle(build, projectName)}
    meta={buildMeta(build)}
    badge={{ label: stateLabel(build.state), tone: buildTone(build.state) }}
    onPress={onPress}
  >
    {isFinalBuildState(build.state) ? null : (
      <JobProgress value={build.progress} tone={buildTone(build.state)} label="Build progress" />
    )}
  </ResourceItem>
);

export default BuildCard;
