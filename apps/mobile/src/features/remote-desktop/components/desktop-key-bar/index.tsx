import { ScrollView, View } from "react-native";

import IconButton from "@/components/ui/icon-button";
import Pressable from "@/components/ui/pressable";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import { HitSlop, IconSize, MaxFontSizeMultiplier } from "@/theme";

import type { DesktopKeyboardState } from "../../hooks/use-desktop-keyboard";
import { DESKTOP_ICONS, DESKTOP_VIEW_COPY } from "../../utils/content";
import createStyles from "./styles";

export type DesktopKeyBarProps = Pick<DesktopKeyboardState, "modifiers" | "keys" | "press" | "hold" | "close"> & { bottomInset: number };

/** Keys a phone keyboard lacks, above it. Held modifiers apply to the next key pressed here. */
const DesktopKeyBar = ({ modifiers, keys, press, hold, close, bottomInset }: DesktopKeyBarProps) => {
  const { theme, styles } = useThemeStyles(createStyles);
  return (
    <View style={[styles.bar, { paddingBottom: bottomInset }]} testID="desktop-key-bar">
      <ScrollView
        horizontal
        keyboardShouldPersistTaps="always"
        showsHorizontalScrollIndicator={false}
        style={styles.keys}
        contentContainerStyle={styles.content}
      >
        {modifiers.map(({ modifier, label, active }) => (
          <Pressable
            key={modifier}
            accessibilityRole="button"
            accessibilityLabel={DESKTOP_VIEW_COPY.modifierLabel(label)}
            accessibilityState={{ selected: active }}
            haptic="selection"
            hitSlop={HitSlop.sm}
            onPress={() => hold(modifier)}
            style={[styles.key, active && styles.held]}
            testID={`desktop-hold-${modifier}`}
          >
            <Text variant="label" color={active ? "accentInk" : "text"} maxFontSizeMultiplier={MaxFontSizeMultiplier.chrome}>
              {label}
            </Text>
          </Pressable>
        ))}
        {keys.map((shortcut) => {
          const { id, label, icon: IconComponent } = shortcut;
          return (
            <Pressable
              key={id}
              accessibilityRole="button"
              accessibilityLabel={label}
              haptic="tap"
              hitSlop={HitSlop.sm}
              onPress={() => press(shortcut)}
              style={styles.key}
              testID={`desktop-key-${id}`}
            >
              {IconComponent ? (
                <IconComponent size={IconSize.sm} color={theme.colors.text} />
              ) : (
                <Text variant="label" maxFontSizeMultiplier={MaxFontSizeMultiplier.chrome}>
                  {label}
                </Text>
              )}
            </Pressable>
          );
        })}
      </ScrollView>
      <IconButton icon={DESKTOP_ICONS.hideKeyboard} label={DESKTOP_VIEW_COPY.hideKeyboard} onPress={close} testID="desktop-key-hide" />
    </View>
  );
};

export default DesktopKeyBar;
