import { Icon } from "../../../components/Icon";
import { Text } from "../../../components/Text";
import { TONE_COLORS, type Tone } from "../../../theme/colors";
import type { IconName } from "../../../theme/icons";
import styles from "./Keybindings.module.css";

export function RowNote({ icon, tone = "neutral", message }: { icon: IconName; tone?: Tone; message: string }) {
  return (
    <span className={styles.note}>
      <Icon name={icon} size={12} color={TONE_COLORS[tone].fg} />
      <Text variant="caption" color={TONE_COLORS[tone].fg} wrap lines={null}>
        {message}
      </Text>
    </span>
  );
}
