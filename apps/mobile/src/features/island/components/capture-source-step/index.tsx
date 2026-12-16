import { useState } from "react";
import { StyleSheet, View } from "react-native";

import Button from "@/components/ui/button";
import SegmentedControl from "@/components/ui/segmented-control";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import type { Theme } from "@/theme";

import type { CaptureOption, CaptureSource } from "../../types";
import { CAPTURE_COPY } from "../../utils/constants";
import { CAPTURE_ICONS } from "../../utils/icons";

export type CaptureSourceStepProps = {
  options: CaptureOption[];
  disabled?: boolean;
  onSelect: (source: CaptureSource) => void;
};

const createStyles = ({ spacing }: Theme) => StyleSheet.create({ root: { gap: spacing.md } });

const CaptureSourceStep = ({ options, disabled = false, onSelect }: CaptureSourceStepProps) => {
  const { styles } = useThemeStyles(createStyles);
  const [source, setSource] = useState<CaptureSource>(options[0]?.id ?? "app");
  const selected = options.find((option) => option.id === source) ?? options[0];
  const segments = options.map((option) => ({
    value: option.id,
    label: option.short,
    icon: CAPTURE_ICONS[option.id],
    accessibilityHint: option.description,
    disabled,
  }));

  return (
    <View style={styles.root}>
      <SegmentedControl segments={segments} value={source} onChange={setSource} accessibilityLabel={CAPTURE_COPY.sources} testID="capture-source" />
      {selected ? (
        <Text variant="caption" color="textSecondary" numberOfLines={2}>
          {selected.description}
        </Text>
      ) : null}
      <Button
        label={CAPTURE_COPY.capture}
        icon={CAPTURE_ICONS[source]}
        loading={disabled}
        onPress={() => onSelect(source)}
        accessibilityHint={selected?.description}
        stretch
        testID="capture-source-confirm"
      />
    </View>
  );
};

export default CaptureSourceStep;
