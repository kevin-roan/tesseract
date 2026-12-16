import { ScrollView, StyleSheet, View } from "react-native";
import { CheckIcon, CopyIcon } from "phosphor-react-native";

import { useCopyText } from "@/hooks/use-copy-text";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import { BorderWidth, type Theme } from "@/theme";

import IconButton from "../icon-button";
import Text from "../text";

export type CodeBlockProps = {
  code: string;
  language?: string;
  copyable?: boolean;
  /** Wraps long lines instead of scrolling sideways. */
  wrap?: boolean;
  testID?: string;
};

const createStyles = ({ colors, spacing, radius }: Theme) =>
  StyleSheet.create({
    block: {
      backgroundColor: colors.codeBackground,
      borderRadius: radius.md,
      borderWidth: BorderWidth.thin,
      borderColor: colors.border,
      overflow: "hidden",
    },
    header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingLeft: spacing.md },
    code: { padding: spacing.md },
    inline: { flexDirection: "row", alignItems: "center" },
    fill: { flex: 1 },
  });

const CodeBlock = ({ code, language, copyable = true, wrap = false, testID }: CodeBlockProps) => {
  const { styles } = useThemeStyles(createStyles);
  const { copied, copy, canCopy } = useCopyText(code);
  const text = (
    <Text variant="code" selectable style={styles.code}>
      {code}
    </Text>
  );
  const body = wrap ? (
    <View style={styles.fill}>{text}</View>
  ) : (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.fill}>
      {text}
    </ScrollView>
  );
  const button = copyable && canCopy ? <IconButton icon={copied ? CheckIcon : CopyIcon} label={copied ? "Copied" : "Copy code"} onPress={() => void copy()} /> : null;

  if (!language) {
    return (
      <View style={[styles.block, styles.inline]} testID={testID}>
        {body}
        {button}
      </View>
    );
  }

  return (
    <View style={styles.block} testID={testID}>
      <View style={styles.header}>
        <Text variant="caption" color="textTertiary">
          {language}
        </Text>
        {button}
      </View>
      {body}
    </View>
  );
};

export default CodeBlock;
