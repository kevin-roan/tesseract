import { View } from "react-native";
import { ArrowSquareOutIcon, CubeIcon, SparkleIcon, StopIcon } from "phosphor-react-native";

import LogView from "@/components/log-view";
import Button from "@/components/ui/button";
import Notice from "@/components/ui/notice";
import Sheet from "@/components/ui/sheet";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import type { useProcessSheet } from "../../hooks/use-process-sheet";
import { PROCESS_COPY } from "../../utils/content";
import createStyles from "./styles";

export type ProcessSheetProps = ReturnType<typeof useProcessSheet>["sheet"];

const ProcessSheet = ({ visible, title, command, meta, lines, error, siteLabel, stopping, fixing, onSite, onProject, onFix, onStop, onClose, onDismissed }: ProcessSheetProps) => {
  const { styles } = useThemeStyles(createStyles);
  return (
    <Sheet visible={visible} onClose={onClose} onDismissed={onDismissed} title={title} testID="process-sheet">
      <View style={styles.head}>
        <Text variant="code" color="textSecondary" selectable>
          {command}
        </Text>
        <Text variant="caption" color="textTertiary">
          {meta}
        </Text>
      </View>
      {error ? <Notice tone="danger" message={error} /> : null}
      <View style={styles.actions}>
        {onSite ? <Button label={PROCESS_COPY.open(siteLabel)} icon={ArrowSquareOutIcon} variant="secondary" size="sm" onPress={onSite} /> : null}
        {onProject ? <Button label={PROCESS_COPY.project} icon={CubeIcon} variant="secondary" size="sm" onPress={onProject} /> : null}
        {onFix ? <Button label={PROCESS_COPY.fix} icon={SparkleIcon} variant="secondary" size="sm" loading={fixing} onPress={onFix} /> : null}
        {onStop ? <Button label={PROCESS_COPY.stop} icon={StopIcon} variant="danger" size="sm" loading={stopping} onPress={onStop} /> : null}
      </View>
      <LogView lines={lines} inline />
    </Sheet>
  );
};

export default ProcessSheet;
