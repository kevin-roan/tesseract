import { AnimatePresence, motion } from "motion/react";
import { cx } from "../../../lib/cx";
import { reveal } from "../../../theme/motion";
import { useSpeechPlayer } from "../hooks/use-speech-player";
import { useSpeechStore } from "../player";
import type { SpeechSource } from "../types";
import { SpeechPlayer } from "./SpeechPlayer";
import styles from "./SpeechBar.module.css";

export interface BackgroundSpeechProps {
  /** Two rows, for the sidebar. */
  stacked?: boolean;
  /** Also shows a reply whose chat is open, for when this covers the chat. */
  always?: boolean;
  /** Returns how to go to the chat, or undefined when it can't be found. */
  opener: (source: SpeechSource) => (() => void) | undefined;
}

/** The player of a reply that is read on after leaving its chat. */
export function BackgroundSpeech({ stacked = false, always = false, opener }: BackgroundSpeechProps) {
  const player = useSpeechPlayer();
  const source = useSpeechStore((state) => (state.background || always ? state.source : null));
  return (
    <AnimatePresence initial={false}>
      {source && player.active ? (
        <motion.div key="speech" className={cx(styles.dock, stacked && styles.stackedDock)} variants={reveal} initial="initial" animate="animate" exit="exit">
          <SpeechPlayer player={player} stacked={stacked} onOpen={opener(source)} />
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
