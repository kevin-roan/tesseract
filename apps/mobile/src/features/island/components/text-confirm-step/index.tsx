import { useState } from "react";
import { View } from "react-native";

import Button from "@/components/ui/button";
import TextField from "@/components/ui/text-field";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import { CAPTURE_COPY } from "../../utils/constants";
import createStyles from "./styles";

export type TextConfirmStepProps = {
  initialText: string;
  onConfirm: (text: string) => void;
};

const TextConfirmStep = ({ initialText, onConfirm }: TextConfirmStepProps) => {
  const { styles } = useThemeStyles(createStyles);
  const [text, setText] = useState(initialText);

  return (
    <View style={styles.step}>
      <TextField
        label={CAPTURE_COPY.textLabel}
        hint={CAPTURE_COPY.textHint}
        value={text}
        onChangeText={setText}
        multiline
        autoCapitalize="sentences"
        autoCorrect
        spellCheck
        testID="recognized-text"
      />
      <Button label={CAPTURE_COPY.useText} disabled={!text.trim()} onPress={() => onConfirm(text)} stretch />
    </View>
  );
};

export default TextConfirmStep;
