import { View } from "react-native";

import Badge from "@/components/ui/badge";
import Pressable from "@/components/ui/pressable";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import type { CommandHint } from "../../utils/slash-commands";
import createStyles from "./styles";

export type SlashCommandHintsProps = {
  items: readonly CommandHint[];
  onSelect: (name: string) => void;
  testID?: string;
};

const SlashCommandHints = ({ items, onSelect, testID = "slash-command-hints" }: SlashCommandHintsProps) => {
  const { styles } = useThemeStyles(createStyles);
  if (items.length === 0) return null;

  return (
    <View style={styles.card} testID={testID}>
      {items.map((item) => (
        <Pressable
          key={item.name}
          accessibilityRole="button"
          accessibilityLabel={item.label}
          accessibilityHint={item.description || undefined}
          onPress={() => onSelect(item.name)}
          style={styles.row}
        >
          <View style={styles.text}>
            <Text variant="code" numberOfLines={1}>
              {item.label}
            </Text>
            {item.description ? (
              <Text variant="caption" color="textSecondary" numberOfLines={1}>
                {item.description}
              </Text>
            ) : null}
          </View>
          <Badge label={item.tag.label} tone={item.tag.tone} />
        </Pressable>
      ))}
    </View>
  );
};

export default SlashCommandHints;
