import { AnimatePresence, motion } from "motion/react";
import { ChoiceDropdown } from "../../../components/ChoiceDropdown";
import { IconButton } from "../../../components/IconButton";
import { Text } from "../../../components/Text";
import { reveal } from "../../../theme/motion";
import { useSpeechBar } from "../hooks/use-speech-bar";
import { SPEECH_LABELS as L } from "../labels";
import styles from "./SpeechBar.module.css";

export interface SpeechBarProps {
  /** The replies on screen; the bar shows while one of them is read. Pass a stable array. */
  ids: readonly string[];
}

export function SpeechBar({ ids }: SpeechBarProps) {
  const bar = useSpeechBar(ids);
  return (
    <AnimatePresence initial={false}>
      {bar.open ? (
        <motion.div key="speech" className={styles.dock} variants={reveal} initial="initial" animate="animate" exit="exit">
          <section className={styles.bar} aria-label={L.bar}>
            <IconButton icon="skip-back" label={L.back} size={24} onClick={bar.back} />
            <IconButton icon={bar.face.icon} label={bar.face.label} size={24} disabled={bar.recording} onClick={bar.toggle} />
            <IconButton icon="skip-forward" label={L.forward} size={24} onClick={bar.forward} />
            <Text variant="caption" color="text-secondary" className={styles.sentence}>
              {bar.sentence}
            </Text>
            <Text variant="caption" color="text-tertiary" tabular className={styles.position}>
              {bar.position}
            </Text>
            <ChoiceDropdown variant="toolbar" tooltip={L.speed} options={bar.rates} value={bar.rate} onChange={bar.setRate} />
            <IconButton icon="close" label={L.stop} size={24} onClick={bar.stop} />
          </section>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
