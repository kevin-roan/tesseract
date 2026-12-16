import { AnimatePresence, motion } from "motion/react";
import { useRef } from "react";
import { createPortal } from "react-dom";
import { cx } from "../../lib/cx";
import { dialog as sheetMotion, fade } from "../../theme/motion";
import { useDialogBehavior } from "../DialogShell";
import { IconButton } from "../IconButton";
import { IMAGE_VIEWER_LABELS } from "./labels";
import styles from "./ImageViewer.module.css";

export interface ImageViewerProps {
  open: boolean;
  src: string | null;
  name: string;
  onClose(): void;
}

/** Full-window view of an image; closes on Escape, the close button or a click outside the image. */
export function ImageViewer({ open, src, name, onClose }: ImageViewerProps) {
  const layerRef = useRef<HTMLDivElement>(null);
  const active = open && !!src;
  useDialogBehavior({ active, sheetRef: layerRef, onClose });

  return createPortal(
    <AnimatePresence>
      {active ? (
        <motion.div
          key="image-viewer"
          ref={layerRef}
          className={cx(styles.layer, "to-no-drag")}
          role="dialog"
          aria-modal
          aria-label={name}
          tabIndex={-1}
          variants={fade}
          initial="initial"
          animate="animate"
          exit="exit"
          onClick={(event) => {
            if (event.target === event.currentTarget) onClose();
          }}
        >
          <motion.img src={src} alt={name} className={styles.image} variants={sheetMotion} draggable={false} />
          <IconButton icon="close" label={IMAGE_VIEWER_LABELS.close} variant="round" className={styles.close} onClick={onClose} />
          <span className={styles.caption}>{name}</span>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
