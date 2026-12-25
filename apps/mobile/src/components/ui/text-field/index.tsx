import { useContext, useRef, useState, type ReactNode, type Ref } from "react";
import { StyleSheet, TextInput, View, type TextInputProps } from "react-native";
import { EyeIcon, EyeSlashIcon } from "phosphor-react-native";

import { useThemeStyles } from "@/hooks/use-theme-styles";
import { BorderWidth, MinTouchTarget, Opacity, type Theme } from "@/theme";

import { SheetRevealContext } from "../sheet/reveal-context";
import IconButton from "../icon-button";
import Text from "../text";

export type TextFieldProps = Omit<TextInputProps, "style"> & {
  label?: string;
  hint?: string;
  error?: string;
  /** Hidden text with a reveal button. */
  secret?: boolean;
  mono?: boolean;
  leading?: ReactNode;
  trailing?: ReactNode;
  /** Takes the height its parent leaves, for a text that fills the screen and scrolls inside. */
  fill?: boolean;
  ref?: Ref<TextInput>;
};

const createStyles = ({ colors, spacing, radius, text }: Theme) =>
  StyleSheet.create({
    root: { gap: spacing.xs + spacing.xxs },
    box: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      minHeight: MinTouchTarget,
      paddingHorizontal: spacing.base,
      borderRadius: radius.xl,
      borderWidth: BorderWidth.thin,
      borderColor: "transparent",
      backgroundColor: colors.surface,
    },
    focused: { borderColor: colors.focusRing },
    invalid: { borderColor: colors.danger },
    disabled: { opacity: Opacity.disabled },
    input: { ...text.body, lineHeight: undefined, flex: 1, color: colors.text, paddingVertical: spacing.sm },
    mono: { fontFamily: text.code.fontFamily },
    // Capped so long text scrolls inside the field and the caret stays above the keyboard.
    multiline: { minHeight: MinTouchTarget * 2, maxHeight: MinTouchTarget * 4, textAlignVertical: "top" },
    fill: { flex: 1 },
    fillBox: { flex: 1, alignItems: "stretch" },
    fillInput: { textAlignVertical: "top" },
  });

const TextField = ({ label, hint, error, secret = false, mono = false, leading, trailing, fill = false, multiline, editable = true, onFocus, onBlur, ref, ...input }: TextFieldProps) => {
  const { theme, styles } = useThemeStyles(createStyles);
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const note = error ?? hint;
  const boxRef = useRef<View>(null);
  const reveal = useContext(SheetRevealContext);

  return (
    <View style={[styles.root, fill && styles.fill]}>
      {label ? (
        <Text variant="label" color="textSecondary">
          {label}
        </Text>
      ) : null}
      <View ref={boxRef} collapsable={false} style={[styles.box, fill && styles.fillBox, focused && styles.focused, error ? styles.invalid : null, !editable && styles.disabled]}>
        {leading}
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          placeholderTextColor={theme.colors.textTertiary}
          keyboardAppearance={theme.keyboardAppearance}
          selectionColor={theme.colors.accent}
          autoCapitalize="none"
          autoCorrect={false}
          {...input}
          multiline={multiline}
          editable={editable}
          secureTextEntry={secret && !revealed}
          onFocus={(event) => {
            setFocused(true);
            reveal?.(boxRef);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          style={[styles.input, mono && styles.mono, multiline && (fill ? styles.fillInput : styles.multiline)]}
        />
        {secret ? (
          <IconButton
            compact
            icon={revealed ? EyeSlashIcon : EyeIcon}
            label={revealed ? "Hide" : "Show"}
            onPress={() => setRevealed((current) => !current)}
          />
        ) : null}
        {trailing}
      </View>
      {note ? (
        <Text variant="caption" color={error ? "danger" : "textTertiary"} accessibilityRole={error ? "alert" : undefined}>
          {note}
        </Text>
      ) : null}
    </View>
  );
};

export default TextField;
