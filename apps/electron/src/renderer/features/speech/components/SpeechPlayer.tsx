import { ChoiceDropdown } from "../../../components/ChoiceDropdown";
import { IconButton } from "../../../components/IconButton";
import { Text } from "../../../components/Text";
import { cx } from "../../../lib/cx";
import type { SpeechPlayerState } from "../hooks/use-speech-player";
import { SPEECH_LABELS as L } from "../labels";
import { SpeechControls } from "./SpeechControls";
import styles from "./SpeechBar.module.css";

export interface SpeechPlayerProps {
  player: SpeechPlayerState;
  /** Two rows, for a narrow column. */
  stacked?: boolean;
  /** Goes to the chat being read. */
  onOpen?: () => void;
}

export function SpeechPlayer({ player, stacked = false, onOpen }: SpeechPlayerProps) {
  const sentence = (
    <Text variant="caption" color="text-secondary" className={styles.sentence}>
      {player.sentence}
    </Text>
  );
  return (
    <section className={cx(styles.bar, stacked && styles.stacked)} aria-label={L.bar}>
      <div className={styles.controls}>
        <SpeechControls player={player} />
      </div>
      {onOpen ? (
        <button type="button" className={styles.open} aria-label={L.open} onClick={onOpen}>
          {sentence}
        </button>
      ) : (
        sentence
      )}
      <Text variant="caption" color="text-tertiary" tabular className={styles.position}>
        {player.position}
      </Text>
      <ChoiceDropdown className={styles.speed} variant="toolbar" tooltip={L.speed} options={player.rates} value={player.rate} onChange={player.setRate} />
      <IconButton icon="close" label={L.stop} size={24} className={styles.close} onClick={player.stop} />
    </section>
  );
}
