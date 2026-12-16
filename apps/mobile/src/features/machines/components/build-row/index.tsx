import { HammerIcon } from "phosphor-react-native";
import type { BuildJob } from "@tesseract/protocol";

import Badge from "@/components/ui/badge";
import Row from "@/components/ui/row";
import { buildMeta, buildSubtitle } from "@/features/sandbox/utils/describe";
import { buildTargetLabel } from "@/features/sandbox/utils/labels";
import { buildTone, stateLabel } from "@/features/sandbox/utils/states";

export type BuildRowProps = { build: BuildJob; projectName: string | null; onPress: () => void };

const BuildRow = ({ build, projectName, onPress }: BuildRowProps) => (
  <Row
    icon={HammerIcon}
    title={buildTargetLabel(build.target)}
    subtitle={[buildSubtitle(build, projectName), buildMeta(build)].filter(Boolean).join(" · ")}
    trailing={<Badge label={stateLabel(build.state)} tone={buildTone(build.state)} />}
    onPress={onPress}
    testID={`build-${build.id}`}
  />
);

export default BuildRow;
