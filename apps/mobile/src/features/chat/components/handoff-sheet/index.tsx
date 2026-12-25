import { View } from "react-native";
import { ArrowsLeftRightIcon } from "phosphor-react-native";

import AccentedIcon from "@/components/ui/accented-icon";
import Button from "@/components/ui/button";
import ListSection from "@/components/ui/list-section";
import Notice from "@/components/ui/notice";
import Row from "@/components/ui/row";
import Sheet from "@/components/ui/sheet";
import Text from "@/components/ui/text";
import TextField from "@/components/ui/text-field";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import type { ChatHandoffState } from "../../hooks/use-chat-handoff";
import { HANDOFF_COPY } from "../../utils/content";
import RunChoicePicker from "../run-choice-picker";
import createStyles from "./styles";

export type HandoffSheetProps = { handoff: ChatHandoffState };

/** Asks which provider goes on with a copy of the chat, and says what happens to the original. */
const HandoffSheet = ({ handoff }: HandoffSheetProps) => {
  const { styles } = useThemeStyles(createStyles);
  const { target, choice, starting, error } = handoff;

  return (
    <Sheet
      visible={handoff.visible}
      onClose={handoff.close}
      title={HANDOFF_COPY.title}
      avoidKeyboard
      testID="handoff-sheet"
      footer={
        <>
          {handoff.blocked ? <Notice tone="warning" message={handoff.blocked} testID="handoff-blocked" /> : null}
          {error ? <Notice tone="danger" message={error} testID="handoff-error" /> : null}
          <Button label={HANDOFF_COPY.confirm} icon={ArrowsLeftRightIcon} onPress={handoff.submit} loading={starting} disabled={!handoff.canStart && !starting} stretch testID="handoff-submit" />
        </>
      }
    >
      <View style={styles.content}>
        <ListSection title={HANDOFF_COPY.providers}>
          {handoff.options.map(({ id, label, icon, accent }) => (
            <Row
              key={id}
              title={label}
              icon={icon}
              leading={accent ? <AccentedIcon icon={icon} accent={accent} /> : undefined}
              checked={id === target?.id}
              disabled={starting}
              onPress={() => choice.agent.select(id)}
              testID={`handoff-provider-${id}`}
            />
          ))}
        </ListSection>
        <RunChoicePicker choice={choice} showAgent={false} manageable={false} disabled={starting} testID="handoff" />
        <TextField
          label={HANDOFF_COPY.message}
          value={handoff.message}
          onChangeText={handoff.setMessage}
          error={handoff.tooLong ? HANDOFF_COPY.tooLong : undefined}
          autoCapitalize="sentences"
          autoCorrect
          multiline
          editable={!starting}
          testID="handoff-message"
        />
        {target ? (
          <View style={styles.explanation}>
            <Text variant="bodySmall" color="textSecondary">
              {HANDOFF_COPY.copied(target.name)}
            </Text>
            <Text variant="bodySmall" color="textSecondary">
              {HANDOFF_COPY.shared(target.name)}
            </Text>
            {handoff.attached > 0 ? (
              <Text variant="bodySmall" color="textSecondary">
                {HANDOFF_COPY.attached(handoff.attached)}
              </Text>
            ) : null}
            {handoff.stopsAutoResume ? (
              <Text variant="bodySmall" color="textSecondary">
                {HANDOFF_COPY.autoResume}
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>
    </Sheet>
  );
};

export default HandoffSheet;
