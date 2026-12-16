import { useMemo } from "react";
import { View } from "react-native";
import type { LogLine } from "@tesseract/protocol";
import { WarningCircleIcon } from "phosphor-react-native";

import LogView from "@/components/log-view";
import Notice from "@/components/ui/notice";
import { useAppTheme } from "@/hooks/use-app-theme";

import { NEW_PROJECT_COPY } from "../../utils/new-project";
import createStyles from "./styles";

export type CloneProgressProps = {
  lines: readonly LogLine[];
  emptyLabel: string;
  failure: string | null;
  actionLabel: string;
  onAction: () => void;
};

const CloneProgress = ({ lines, emptyLabel, failure, actionLabel, onAction }: CloneProgressProps) => {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  return (
    <View style={styles.body}>
      {failure ? (
        <Notice
            tone="danger"
            icon={WarningCircleIcon}
            title={NEW_PROJECT_COPY.cloneFailed}
            message={failure}
            actionLabel={actionLabel}
            onAction={onAction}
          />
      ) : null}
      <View style={styles.fill}>
        <LogView lines={lines} emptyLabel={emptyLabel} style={styles.log} />
      </View>
    </View>
  );
};

export default CloneProgress;
