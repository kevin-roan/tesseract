import { View } from "react-native";
import { StopIcon } from "phosphor-react-native";
import type { ProcessInfo } from "@tesseract/protocol";

import IconButton from "@/components/ui/icon-button";
import Row from "@/components/ui/row";
import StatusDot from "@/components/ui/status-dot";
import { processMeta } from "@/features/sandbox/utils/describe";
import { processTone } from "@/features/sandbox/utils/states";

import { MACHINE_TAB_COPY } from "../../utils/content";
import styles from "./styles";

export type ProcessRowProps = {
  process: ProcessInfo;
  projectName: string | null;
  stopping?: boolean;
  onOpen: () => void;
  onStop?: () => void;
};

const ProcessRow = ({ process, projectName, stopping = false, onOpen, onStop }: ProcessRowProps) => (
  <View style={styles.root}>
    <View style={styles.row}>
      <Row
        title={process.name}
        subtitle={[projectName, processMeta(process)].filter(Boolean).join(" · ")}
        leading={<StatusDot tone={processTone(process.state)} live={process.state === "starting"} />}
        onPress={onOpen}
        testID={`process-${process.id}`}
      />
    </View>
    {onStop ? <IconButton icon={StopIcon} label={MACHINE_TAB_COPY.stop(process.name)} loading={stopping} onPress={onStop} /> : null}
  </View>
);

export default ProcessRow;
