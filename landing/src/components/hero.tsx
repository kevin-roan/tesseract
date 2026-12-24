"use client";

import Image from "next/image";
import { motion } from "motion/react";

import { hero } from "@/content/site";
import { appear } from "@/lib/motion";

import Button from "./button";
import SplitHeading from "./split-heading";
import styles from "./hero.module.css";

export default function Hero() {
  return (
    <section id="top" className={styles.root}>
      <div className={`container ${styles.copy}`}>
        <SplitHeading lines={hero.title} className={styles.title} delay={0.1} />
        <motion.p className={styles.lead} {...appear(0.6)}>
          {hero.lead}
        </motion.p>
        <motion.div className={styles.actions} {...appear(0.75)}>
          <Button href={hero.primary.href} icon="apple">
            {hero.primary.label}
          </Button>
          <Button href={hero.secondary.href} variant="link" trailing="chevron">
            {hero.secondary.label}
          </Button>
        </motion.div>
      </div>
      <motion.div className={`container ${styles.visual}`} {...appear(0.9)}>
        <div className={styles.frame}>
          <Image
            src="/desktop-hero.png"
            alt="Tesseract sandbox overview with CPU, memory, disk and uptime"
            width={1901}
            height={1023}
            priority
            sizes="(max-width: 1200px) 100vw, 1180px"
            className={styles.image}
          />
        </div>
        <motion.div className={styles.phone} {...appear(1.1)}>
          <div className={styles.bezel}>
            <span className={`${styles.button} ${styles.action}`} />
            <span className={`${styles.button} ${styles.volUp}`} />
            <span className={`${styles.button} ${styles.volDown}`} />
            <span className={`${styles.button} ${styles.power}`} />
            <div className={styles.screen}>
              <Image
                src="/hero-phone.jpeg"
                alt="Tesseract app home screen with chat prompt and tab bar"
                width={589}
                height={1280}
                sizes="260px"
                className={styles.phoneImage}
              />
              <span className={styles.island} />
            </div>
          </div>
        </motion.div>
      </motion.div>
    </section>
  );
}
