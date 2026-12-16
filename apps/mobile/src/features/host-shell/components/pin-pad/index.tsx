import { View } from "react-native";
import Animated from "react-native-reanimated";
import { ArrowRightIcon, BackspaceIcon } from "phosphor-react-native";

import Pressable from "@/components/ui/pressable";
import Spinner from "@/components/ui/spinner";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useShake } from "@/hooks/use-shake";
import { IconSize } from "@/theme";

import { usePinDot } from "./hooks/use-pin-dot";
import createStyles from "./styles";
import { PIN_KEYS, pinDotCount, pinKeyId, pinKeyLabel, type PinKey } from "./utils/keys";

export type { PinKey } from "./utils/keys";

export type PinPadProps = {
  entered: number;
  minLength: number;
  onPress: (key: PinKey) => void;
  canSubmit: boolean;
  submitLabel: string;
  loading?: boolean;
  disabled?: boolean;
  error?: boolean;
};

type PinDotProps = {
  filled: boolean;
  error: boolean;
  styles: ReturnType<typeof createStyles>;
};

const PinDot = ({ filled, error, styles }: PinDotProps) => {
  const fillStyle = usePinDot(filled);

  return (
    <View style={[styles.dot, error && styles.dotError]}>
      <Animated.View style={[styles.dotFill, fillStyle]} />
    </View>
  );
};

type PinPadKeyProps = {
  pinKey: PinKey;
  label: string;
  onPress: (key: PinKey) => void;
  disabled: boolean;
  loading: boolean;
  styles: ReturnType<typeof createStyles>;
};

const PinPadKey = ({ pinKey, label, onPress, disabled, loading, styles }: PinPadKeyProps) => {
  const { colors } = useAppTheme();
  const submit = pinKey.kind === "submit";

  return (
    <Pressable
      onPress={() => onPress(pinKey)}
      disabled={disabled}
      feedback="control"
      haptic={submit ? "selection" : "tap"}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, busy: submit && loading }}
      style={[styles.key, pinKey.kind === "delete" && styles.keyQuiet, submit && styles.keySubmit, disabled && styles.disabled]}
    >
      {pinKey.kind === "digit" ? (
        <Text variant="h2">{pinKey.digit}</Text>
      ) : pinKey.kind === "delete" ? (
        <BackspaceIcon size={IconSize.lg} color={colors.textSecondary} />
      ) : loading ? (
        <Spinner color="accentInk" />
      ) : (
        <ArrowRightIcon size={IconSize.lg} color={colors.accentInk} />
      )}
    </Pressable>
  );
};

const PinPad = ({ entered, minLength, onPress, canSubmit, submitLabel, loading = false, disabled = false, error = false }: PinPadProps) => {
  const { styles } = useThemeStyles(createStyles);
  const dots = pinDotCount(entered, minLength);
  const shake = useShake(error);

  return (
    <View style={styles.pad}>
      <Animated.View style={[styles.dots, shake]} accessibilityRole="text" accessibilityLabel={`${entered} digits entered`}>
        {Array.from({ length: dots }, (_, index) => (
          <PinDot key={index} filled={index < entered} error={error} styles={styles} />
        ))}
      </Animated.View>
      <View style={styles.grid}>
        {PIN_KEYS.map((row, rowIndex) => (
          <View key={rowIndex} style={styles.row}>
            {row.map((key) => (
              <PinPadKey
                key={pinKeyId(key)}
                pinKey={key}
                label={pinKeyLabel(key, submitLabel)}
                onPress={onPress}
                disabled={disabled || loading || (key.kind === "submit" && !canSubmit)}
                loading={loading}
                styles={styles}
              />
            ))}
          </View>
        ))}
      </View>
    </View>
  );
};

export default PinPad;
