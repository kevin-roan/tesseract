import { Switch, View } from "react-native";

import Row from "@/components/ui/row";
import { AGENT_DETAILS } from "@/features/chat/utils/agents";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import { IconSize } from "@/theme";

import type { ProviderItem } from "../../hooks/use-providers-screen";
import { PROVIDERS_COPY } from "../../utils/content";
import createStyles from "./styles";

export type ProviderRowProps = {
  item: ProviderItem;
  disabled?: boolean;
  onPress: (id: string) => void;
  onToggle: (id: string, enabled: boolean) => void;
};

const ProviderRow = ({ item, disabled = false, onPress, onToggle }: ProviderRowProps) => {
  const { theme, styles } = useThemeStyles(createStyles);
  const AgentIcon = AGENT_DETAILS[item.agent].icon;
  return (
    <View style={styles.line}>
      <View style={styles.row}>
        <Row
          leading={
            <View style={styles.leading}>
              <AgentIcon size={IconSize.md} color={theme.colors[item.attention ? "warning" : "textSecondary"]} />
              {item.accent ? <View style={[styles.accent, { backgroundColor: item.accent }]} /> : null}
            </View>
          }
          title={item.name}
          subtitle={item.status}
          meta={item.version}
          onPress={() => onPress(item.id)}
          testID={`provider-${item.id}`}
        />
      </View>
      <Switch
        accessibilityLabel={PROVIDERS_COPY.turnOn(item.name)}
        value={item.enabled}
        onValueChange={(enabled) => onToggle(item.id, enabled)}
        disabled={disabled}
        trackColor={{ true: theme.colors.accent, false: theme.colors.backgroundSelected }}
        thumbColor={theme.colors.switchKnob}
        ios_backgroundColor={theme.colors.backgroundSelected}
        testID={`provider-${item.id}-switch`}
      />
    </View>
  );
};

export default ProviderRow;
