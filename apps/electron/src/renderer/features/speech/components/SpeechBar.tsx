import { AnimatePresence, motion } from "motion/react";
import { reveal } from "../../../theme/motion";
import { useSpeechBar } from "../hooks/use-speech-bar";
import { SpeechPlayer } from "./SpeechPlayer";
import styles from "./SpeechBar.module.css";

export interface SpeechBarProps {
  /** The replies on screen; the bar shows while one of them is read. Pass a stable array. */
  ids: readonly string[];
}

export function SpeechBar({ ids }: SpeechBarProps) {
  const { open, player } = useSpeechBar(ids);
  return (
    <AnimatePresence initial={false}>
      {open ? (
        <motion.div key="speech" className={styles.dock} variants={reveal} initial="initial" animate="animate" exit="exit">
          <SpeechPlayer player={player} />
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
