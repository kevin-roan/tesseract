"use client";

import { motion } from "motion/react";

import { nav } from "@/content/site";
import { useScrollDirection } from "@/hooks/use-scroll-direction";
import { ease } from "@/lib/motion";

import Brand from "./brand";
import styles from "./nav.module.css";

export default function Nav() {
  const { scrolled } = useScrollDirection();

  return (
    <motion.header
      className={`${styles.root} ${scrolled ? styles.scrolled : ""}`}
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.8, ease }}
    >
      <div className={styles.inner}>
        <Brand />
        <div className={styles.end}>
          <nav className={styles.links} aria-label="Sections">
            {nav.map((item) => (
              <a key={item.href} href={item.href}>
                {item.label}
              </a>
            ))}
          </nav>
          <span className={styles.divider} aria-hidden />
          <a href="/#download" className={styles.cta}>
            Download
          </a>
        </div>
      </div>
    </motion.header>
  );
}
