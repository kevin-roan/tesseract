import { View } from "react-native";
import { ArrowClockwiseIcon, ArrowsClockwiseIcon, MonitorIcon, PlayIcon, PlusIcon, StopIcon } from "phosphor-react-native";

import Badge from "@/components/ui/badge";
import Button from "@/components/ui/button";
import Header from "@/components/ui/header";
import ListSection from "@/components/ui/list-section";
import Notice from "@/components/ui/notice";
import Screen from "@/components/ui/screen";
import Text from "@/components/ui/text";
import TextField from "@/components/ui/text-field";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import { useHostRun } from "../../hooks/use-host-run";
import { RUN_COPY } from "../../utils/run";
import DefineRow from "../define-row";
import createStyles from "./styles";

const HostRunView = () => {
  const screen = useHostRun();
  const { styles } = useThemeStyles(createStyles);
  const { form, state, run } = screen;

  return (
    <Screen
      avoidKeyboard
      header={<Header title={RUN_COPY.title} subtitle={screen.subtitle ?? RUN_COPY.subtitle} onBack={screen.nav.back} />}
      testID="host-run-screen"
    >
      {screen.notice ? <Notice tone="danger" message={screen.notice} /> : null}
      <View style={styles.body}>
        <TextField
          mono
          label={RUN_COPY.folder}
          hint={RUN_COPY.folderHint}
          autoCapitalize="none"
          autoCorrect={false}
          editable={!form.disabled}
          placeholder={RUN_COPY.folderPlaceholder}
          value={form.folder}
          onChangeText={form.setFolder}
        />
        <ListSection title={RUN_COPY.definesTitle} variant="plain">
          {form.defines.map((row) => (
            <DefineRow key={row.id} row={row} disabled={form.disabled} onChange={form.updateDefine} onRemove={form.removeDefine} />
          ))}
          <View style={styles.actions}>
            <Button label={RUN_COPY.addDefine} icon={PlusIcon} variant="secondary" size="sm" disabled={form.disabled} onPress={form.addDefine} />
          </View>
        </ListSection>
        <TextField
          mono
          label={RUN_COPY.args}
          hint={RUN_COPY.argsHint}
          autoCapitalize="none"
          autoCorrect={false}
          editable={!form.disabled}
          placeholder={RUN_COPY.argsPlaceholder}
          value={form.args}
          onChangeText={form.setArgs}
        />
        <View style={styles.actions}>
          {state.live ? (
            <Button label={RUN_COPY.stop} icon={StopIcon} variant="danger" loading={screen.stop.pending} onPress={screen.stop.press} />
          ) : (
            <Button label={RUN_COPY.start} icon={PlayIcon} loading={screen.start.pending} onPress={screen.start.submit} />
          )}
          <Badge label={state.label} tone={state.tone} inline />
          <Button label={RUN_COPY.showScreen} icon={MonitorIcon} variant="secondary" onPress={screen.nav.display} />
        </View>
        {screen.reload.visible || screen.restart.visible ? (
          <View style={styles.actions}>
            {screen.reload.visible ? (
              <Button label={RUN_COPY.reload} icon={ArrowClockwiseIcon} variant="secondary" size="sm" loading={screen.reload.pending} onPress={screen.reload.press} />
            ) : null}
            {screen.restart.visible ? (
              <Button label={RUN_COPY.restart} icon={ArrowsClockwiseIcon} variant="secondary" size="sm" loading={screen.restart.pending} onPress={screen.restart.press} />
            ) : null}
          </View>
        ) : null}
      </View>
      {run ? (
        <ListSection title={RUN_COPY.logsTitle} variant="plain">
          <View style={styles.log}>
            {screen.logs.length === 0 ? (
              <Text variant="caption" color="textTertiary">
                {RUN_COPY.noLogs}
              </Text>
            ) : (
              screen.logs.map((line, index) => (
                <Text key={index} style={styles.line} selectable>
                  {line}
                </Text>
              ))
            )}
          </View>
        </ListSection>
      ) : null}
    </Screen>
  );
};

export default HostRunView;
