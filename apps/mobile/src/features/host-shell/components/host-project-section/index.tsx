import { useMemo } from "react";
import { View } from "react-native";

import Button from "@/components/ui/button";
import ListSection from "@/components/ui/list-section";
import Notice from "@/components/ui/notice";
import Text from "@/components/ui/text";
import GitSheets from "@/features/sandbox/components/git-sheets";
import { useAppTheme } from "@/hooks/use-app-theme";

import type { HostProjectState } from "../../hooks/use-host-project";
import { HOST_PROJECT_COPY as COPY, HOST_PROJECT_ICONS as ICONS } from "../../utils/content";
import createStyles from "./styles";

export type HostProjectSectionProps = {
  state: HostProjectState;
  testID?: string;
};

/** "This computer": Claude chat, a shell and git on the project's copy on the paired host. */
const HostProjectSection = ({ state, testID = "host-project" }: HostProjectSectionProps) => {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  if (state.kind === "hidden") return null;

  return (
    <ListSection variant="plain" title={COPY.title} testID={testID}>
      {state.kind === "connect" ? (
        <Notice tone="warning" message={COPY.connect} actionLabel={COPY.connectAction} onAction={state.connect} />
      ) : null}
      {state.kind === "missing" ? <Notice message={COPY.missing} /> : null}
      {state.kind === "ready" ? (
        <View style={styles.body}>
          <Text variant="caption" color="textSecondary" numberOfLines={1} style={styles.path}>
            {state.path}
          </Text>
          <View style={styles.actions}>
            <Button label={COPY.claude} icon={ICONS.claude} size="sm" onPress={state.claude} />
            <Button label={COPY.shell} icon={ICONS.shell} variant="secondary" size="sm" onPress={state.shell} />
            <Button
              label={COPY.git}
              icon={ICONS.git}
              variant="secondary"
              size="sm"
              onPress={state.git.openMenu}
              disabled={state.git.pending !== null}
            />
          </View>
          <Text variant="caption" color="textTertiary">
            {COPY.warning}
          </Text>
          {state.notice ? <Notice tone={state.notice.tone} message={state.notice.message} actionLabel={COPY.dismiss} onAction={state.dismissNotice} /> : null}
          <GitSheets git={state.git} title={COPY.gitTitle} testID={testID} />
        </View>
      ) : null}
    </ListSection>
  );
};

export default HostProjectSection;
