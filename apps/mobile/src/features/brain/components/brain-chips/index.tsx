import { memo } from "react";
import { StyleSheet, View } from "react-native";
import { BrainIcon } from "phosphor-react-native";
import type { AgentRunBrainContext } from "@tesseract/protocol";

import Chip from "@/components/ui/chip";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import type { Theme } from "@/theme";

import { BRAIN_CHIP_COPY } from "../../utils/content";

export type BrainChipsProps = {
  contexts: readonly (AgentRunBrainContext & { missing?: boolean })[];
  onOpen?: (id: string) => void;
  onRemove?: (id: string) => void;
  testID?: string;
};

const createStyles = ({ spacing }: Theme) => StyleSheet.create({ chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs + spacing.xxs } });

const BrainChips = ({ contexts, onOpen, onRemove, testID }: BrainChipsProps) => {
  const { styles } = useThemeStyles(createStyles);
  if (contexts.length === 0) return null;
  return (
    <View style={styles.chips} testID={testID}>
      {contexts.map(({ id, title, missing = false }) => (
        <Chip
          key={id}
          label={missing ? BRAIN_CHIP_COPY.deleted(title) : title}
          icon={BrainIcon}
          tone={missing ? "danger" : undefined}
          accessibilityHint={onOpen ? BRAIN_CHIP_COPY.hint : undefined}
          onPress={onOpen ? () => onOpen(id) : undefined}
          onRemove={onRemove ? () => onRemove(id) : undefined}
          removeLabel={BRAIN_CHIP_COPY.remove(title)}
          testID={`brain-chip-${id}`}
        />
      ))}
    </View>
  );
};

export default memo(BrainChips);
