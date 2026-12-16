import { View } from "react-native";
import { LockKeyIcon } from "phosphor-react-native";

import Notice from "@/components/ui/notice";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import { ToneColors } from "@/lib/tone";
import { IconSize } from "@/theme";

import type { LockLine, PinState } from "../../types";
import { HOST_SCREEN } from "../../utils/content";
import { PIN_MIN_LENGTH } from "../../utils/constants";
import PinPad, { type PinKey } from "../pin-pad";
import createStyles from "./styles";

export type HostUnlockProps = {
  hostName: string;
  pin: PinState;
  onPress: (key: PinKey) => void;
  canSubmit: boolean;
  submitting: boolean;
  disabled: boolean;
  line: LockLine | null;
  rejectedMessage: string | null;
  pinMissing: boolean;
  message: string | null;
  onRetry: () => void;
};

const HostUnlock = ({
  hostName,
  pin,
  onPress,
  canSubmit,
  submitting,
  disabled,
  line,
  rejectedMessage,
  pinMissing,
  message,
  onRetry,
}: HostUnlockProps) => {
  const { theme, styles } = useThemeStyles(createStyles);

  return (
    <View style={styles.screen}>
      {pinMissing ? <Notice tone="warning" icon={LockKeyIcon} message={HOST_SCREEN.pinMissing} actionLabel={HOST_SCREEN.retry} onAction={onRetry} /> : null}
      {message ? <Notice tone="danger" message={message} actionLabel={HOST_SCREEN.retry} onAction={onRetry} /> : null}
      <View style={styles.center}>
        <LockKeyIcon size={IconSize.xl} color={pin.error ? theme.colors.danger : theme.colors.textSecondary} />
        <View style={styles.heading}>
          <Text variant="h2">{HOST_SCREEN.pinTitle}</Text>
          <Text variant="bodySmall" color="textSecondary">
            {hostName}
          </Text>
        </View>
        <PinPad
          entered={pin.digits.length}
          minLength={PIN_MIN_LENGTH}
          onPress={onPress}
          canSubmit={canSubmit}
          submitLabel={HOST_SCREEN.pinTitle}
          loading={submitting}
          disabled={disabled}
          error={pin.error}
        />
        <View style={styles.status}>
          {rejectedMessage ? (
            <Text variant="bodySmall" color="danger" accessibilityLiveRegion="polite" style={styles.line}>
              {rejectedMessage}
            </Text>
          ) : null}
          {line ? (
            <Text variant="bodySmall" color={ToneColors[line.tone].foreground} accessibilityLiveRegion="polite" style={styles.line}>
              {line.message}
            </Text>
          ) : null}
        </View>
      </View>
    </View>
  );
};

export default HostUnlock;
