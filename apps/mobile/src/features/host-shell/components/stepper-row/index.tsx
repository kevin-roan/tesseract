import { View } from "react-native";
import { MinusIcon, PlusIcon } from "phosphor-react-native";

import IconButton from "@/components/ui/icon-button";
import Row from "@/components/ui/row";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import { STREAM_COPY } from "../../utils/content";
import { stepValue } from "../../utils/stream";
import createStyles from "./styles";

export type StepperRowProps = {
  title: string;
  subtitle: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  format?: (value: number) => string;
  onChange: (value: number) => void;
};

const StepperRow = ({ title, subtitle, value, min, max, step = 1, format = String, onChange }: StepperRowProps) => {
  const { styles } = useThemeStyles(createStyles);
  return (
    <View style={styles.root} accessibilityLabel={`${title}, ${format(value)}`}>
      <View style={styles.row}>
        <Row title={title} subtitle={subtitle} subtitleLines={2} />
      </View>
      <IconButton
        icon={MinusIcon}
        label={`${STREAM_COPY.decrease} ${title}`}
        disabled={value <= min}
        onPress={() => onChange(stepValue(value, -step, min, max))}
      />
      <Text variant="bodySmall" tabular numberOfLines={1} style={styles.value}>
        {format(value)}
      </Text>
      <IconButton
        icon={PlusIcon}
        label={`${STREAM_COPY.increase} ${title}`}
        disabled={value >= max}
        onPress={() => onChange(stepValue(value, step, min, max))}
      />
    </View>
  );
};

export default StepperRow;
