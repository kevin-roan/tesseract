import { useState, type ReactNode, type Ref } from "react";
import { ScrollView, TextInput, View } from "react-native";
import { TextInputWrapper } from "expo-paste-input";
import { ArrowUpIcon, ClipboardIcon, MicrophoneIcon, PaperclipIcon, StopIcon } from "phosphor-react-native";

import { useThemeStyles } from "@/hooks/use-theme-styles";

import IconButton from "../icon-button";
import createStyles from "./styles";

export type ComposerProps = {
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
  onSend: () => void;
  canSend: boolean;
  sending?: boolean;
  /** Offered beside Send, and alone as the primary while the draft is empty. */
  onMic?: () => void;
  micDisabled?: boolean;
  /** Shown instead of Send while a run works and the draft is empty. */
  onStop?: () => void;
  onAttach?: () => void;
  attachDisabled?: boolean;
  /** Images pasted into the input through the system Paste menu, as local file URIs. */
  onPasteImages?: (uris: string[]) => void;
  /** Set while the clipboard holds an image: a button beside the paperclip attaches it. */
  onPaste?: () => void;
  /** Buttons after the attach ones. */
  actions?: ReactNode;
  /** Chips beside the attach button: project, mode, model. */
  tools?: ReactNode;
  /** Above the input: notices, attachments. */
  accessory?: ReactNode;
  /** Replaces input and buttons, e.g. the recording bar. */
  replacement?: ReactNode;
  maxLength?: number;
  autoFocus?: boolean;
  onFocus?: () => void;
  onBlur?: () => void;
  inputRef?: Ref<TextInput>;
  labels?: { send: string; mic: string; stop: string; attach: string; paste?: string };
  testID?: string;
};

const Composer = ({
  value,
  onChangeText,
  placeholder,
  onSend,
  canSend,
  sending = false,
  onMic,
  micDisabled = false,
  onStop,
  onAttach,
  attachDisabled = false,
  onPaste,
  onPasteImages,
  actions,
  tools,
  accessory,
  replacement,
  maxLength,
  autoFocus,
  onFocus,
  onBlur,
  inputRef,
  labels = { send: "Send", mic: "Record voice message", stop: "Stop", attach: "Attach" },
  testID,
}: ComposerProps) => {
  const { theme, styles } = useThemeStyles(createStyles);
  const [focused, setFocused] = useState(false);
  const empty = value.trim().length === 0 && !canSend;
  const showStop = onStop !== undefined && empty;

  return (
    <View style={[styles.shell, focused && styles.focused]} testID={testID}>
      {accessory}
      {replacement ?? (
        <>
          <TextInputWrapper
            onPaste={(payload) => {
              if (payload.type === "images" && payload.uris.length > 0) onPasteImages?.(payload.uris);
            }}
          >
            <TextInput
              ref={inputRef}
              value={value}
              onChangeText={onChangeText}
              placeholder={placeholder}
              accessibilityLabel={placeholder}
              placeholderTextColor={theme.colors.textTertiary}
              selectionColor={theme.colors.accent}
              keyboardAppearance={theme.keyboardAppearance}
              multiline
              maxLength={maxLength}
              autoFocus={autoFocus}
              autoCapitalize="sentences"
              onFocus={() => {
                setFocused(true);
                onFocus?.();
              }}
              onBlur={() => {
                setFocused(false);
                onBlur?.();
              }}
              style={styles.input}
            />
          </TextInputWrapper>
          <View style={styles.bar}>
            {onAttach ? <IconButton icon={PaperclipIcon} label={labels.attach} disabled={attachDisabled} onPress={onAttach} /> : null}
            {onPaste ? <IconButton icon={ClipboardIcon} label={labels.paste ?? "Paste image"} color="accentStrong" onPress={onPaste} testID="composer-paste" /> : null}
            {actions}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              style={styles.tools}
              contentContainerStyle={styles.toolsContent}
            >
              {tools}
            </ScrollView>
            {onMic ? <IconButton icon={MicrophoneIcon} label={labels.mic} disabled={micDisabled} onPress={onMic} /> : null}
            {showStop ? (
              <IconButton variant="filled" icon={StopIcon} label={labels.stop} color="text" onPress={onStop} />
            ) : (
              <IconButton variant="accent" icon={ArrowUpIcon} label={labels.send} disabled={!canSend} loading={sending} onPress={onSend} />
            )}
          </View>
        </>
      )}
    </View>
  );
};

export default Composer;
