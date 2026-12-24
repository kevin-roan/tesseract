"use client";

import { motion } from "motion/react";

import { appear } from "@/lib/motion";

import styles from "./page-header.module.css";

type PageHeaderProps = { eyebrow: string; title: string; lead?: string; meta?: string };

export default function PageHeader({ eyebrow, title, lead, meta }: PageHeaderProps) {
  return (
    <header className={`container ${styles.root}`}>
      <motion.span className={styles.eyebrow} {...appear(0.05)}>
        {eyebrow}
      </motion.span>
      <motion.h1 className={styles.title} {...appear(0.15)}>
        {title}
      </motion.h1>
      {lead ? (
        <motion.p className={styles.lead} {...appear(0.3)}>
          {lead}
        </motion.p>
      ) : null}
      {meta ? (
        <motion.span className={styles.meta} {...appear(0.4)}>
          {meta}
        </motion.span>
      ) : null}
    </header>
  );
}
