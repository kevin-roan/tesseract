import { StyleSheet, View } from "react-native";
import { Image } from "expo-image";

import { useThemeStyles } from "@/hooks/use-theme-styles";
import { AvatarSize, MaxFontSizeMultiplier, type Theme } from "@/theme";

import Text from "../text";
import { initials } from "./utils";

export type AvatarProps = { name: string; photo?: string; size?: keyof typeof AvatarSize };

const createStyles = ({ colors, radius }: Theme) =>
  StyleSheet.create({
    box: { alignItems: "center", justifyContent: "center", borderRadius: radius.full, backgroundColor: colors.backgroundSelected, overflow: "hidden" },
  });

const Avatar = ({ name, photo, size = "md" }: AvatarProps) => {
  const { styles } = useThemeStyles(createStyles);
  const box = { width: AvatarSize[size], height: AvatarSize[size] };
  return (
    <View style={[styles.box, box]} accessibilityLabel={name}>
      {photo ? (
        <Image source={photo} style={box} contentFit="cover" />
      ) : (
        <Text variant="caption" color="textSecondary" maxFontSizeMultiplier={MaxFontSizeMultiplier.chrome}>
          {initials(name)}
        </Text>
      )}
    </View>
  );
};

export default Avatar;
