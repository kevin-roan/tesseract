import { View } from "react-native";
import { BookmarkSimpleIcon } from "phosphor-react-native";

import { NEEDS_ME_COPY } from "@/features/chat/utils/content";
import { useAppTheme } from "@/hooks/use-app-theme";
import { IconSize } from "@/theme";

/** Marks a chat in a list as one the user still wants to check. */
const NeedsMeBadge = () => {
  const { colors } = useAppTheme();
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={NEEDS_ME_COPY.label} testID="needs-me-badge">
      <BookmarkSimpleIcon size={IconSize.sm} weight="fill" color={colors.text} />
    </View>
  );
};

export default NeedsMeBadge;
