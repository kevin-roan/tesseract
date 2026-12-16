import { StyleSheet, View } from "react-native";
import { CubeIcon, type Icon } from "phosphor-react-native";

import { useThemeStyles } from "@/hooks/use-theme-styles";
import { AvatarSize, BorderWidth, type Theme } from "@/theme";

export type ProjectMarkProps = {
  icon?: Icon;
  size?: keyof typeof AvatarSize;
};

const createStyles = ({ colors, radius }: Theme) =>
  StyleSheet.create({
    box: {
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radius.md,
      borderWidth: BorderWidth.thin,
      borderColor: colors.border,
      backgroundColor: colors.backgroundElement,
    },
  });

const ProjectMark = ({ icon: IconComponent = CubeIcon, size = "md" }: ProjectMarkProps) => {
  const { theme, styles } = useThemeStyles(createStyles);
  const side = AvatarSize[size];
  return (
    <View style={[styles.box, { width: side, height: side }]}>
      <IconComponent size={side / 2} color={theme.colors.text} />
    </View>
  );
};

export default ProjectMark;
