import { useEffect, useState } from "react";
import { ScrollView, Text, TextInput, View } from "react-native";

import Pressable from "@/components/ui/pressable";
import { Clipboard, COPY_FEEDBACK_MS } from "@/lib/clipboard";

import type { NativeTerminalController } from "../../hooks/use-native-terminal";
import { TERMINALS_COPY } from "../../utils/content";
import { TERMINAL_COLORS } from "../../utils/palette";
import { styles } from "./styles";

export type TerminalInputBarProps = { terminal: NativeTerminalController };

type KeyProps = { label: string; hint?: string; onPress: () => void };

const Key = ({ label, hint = label, onPress }: KeyProps) => (
  <Pressable accessibilityRole="button" accessibilityLabel={hint} haptic="tap" onPress={onPress} style={styles.key}>
    <Text allowFontScaling={false} style={styles.keyText}>
      {label}
    </Text>
  </Pressable>
);

const TerminalInputBar = ({ terminal }: TerminalInputBarProps) => {
  const [draft, setDraft] = useState("");
  const [copied, setCopied] = useState(false);
  const { send, submit, paste, arrow, text } = terminal;

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPY_FEEDBACK_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  const copyAll = async () => {
    if (await Clipboard?.setStringAsync(text())) setCopied(true);
  };
  const pasteClipboard = async () => paste((await Clipboard?.getStringAsync()) ?? "");
  const enter = () => {
    submit(draft);
    setDraft("");
  };

  return (
    <View style={styles.bar}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" contentContainerStyle={styles.keys}>
        {Clipboard ? (
          <>
            <Key label={TERMINALS_COPY.paste} onPress={() => void pasteClipboard()} />
            <Key label={copied ? TERMINALS_COPY.copied : TERMINALS_COPY.copyAll} onPress={() => void copyAll()} />
          </>
        ) : null}
        <Key label="esc" onPress={() => send("\x1b")} />
        <Key label="tab" onPress={() => send("\t")} />
        <Key label="^C" hint="Control C" onPress={() => send("\x03")} />
        <Key label="^D" hint="Control D" onPress={() => send("\x04")} />
        <Key label="↑" hint="Up" onPress={() => arrow("A")} />
        <Key label="↓" hint="Down" onPress={() => arrow("B")} />
        <Key label="←" hint="Left" onPress={() => arrow("D")} />
        <Key label="→" hint="Right" onPress={() => arrow("C")} />
        <Key label="⌫" hint="Backspace" onPress={() => send("\x7f")} />
      </ScrollView>
      <View style={styles.inputRow}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={enter}
          submitBehavior="submit"
          returnKeyType="send"
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          keyboardAppearance="dark"
          placeholder={TERMINALS_COPY.inputPlaceholder}
          placeholderTextColor={TERMINAL_COLORS.muted}
          style={styles.input}
          testID="terminal-input"
        />
        <Key label="↵" hint="Enter" onPress={enter} />
      </View>
    </View>
  );
};

export default TerminalInputBar;
