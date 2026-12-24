"use client";

import Image from "next/image";
import { animate, motion, useInView, useReducedMotion } from "motion/react";
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";

import { build, buildStages, notifications, shots } from "@/content/site";
import { ease } from "@/lib/motion";

import Device from "../device";
import Panel from "../panel";
import styles from "./visuals.module.css";

const FEED_MS = 3200;

const stageIcons: ReactNode[] = [
  <Fragment key="install">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <path d="m7 10 5 5 5-5M12 15V3" />
  </Fragment>,
  <Fragment key="prebuild">
    <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
    <path d="M3.3 7 12 12l8.7-5M12 22V12" />
  </Fragment>,
  <Fragment key="gradle">
    <path d="m15 12-8.5 8.5a2.12 2.12 0 0 1-3-3L12 9" />
    <path d="M17.64 15 22 10.64" />
    <path d="m20.91 11.7-1.25-1.25c-.6-.6-.93-1.4-.93-2.25v-.86L16.01 4.6a5.56 5.56 0 0 0-3.94-1.64H9l.92.82A6.18 6.18 0 0 1 12 8.4v1.56l2 2h2.47l2.26 1.91" />
  </Fragment>,
  <Fragment key="verify">
    <path d="M20 6 9 17l-5-5" />
  </Fragment>,
];

function Notifications() {
  const reduce = useReducedMotion();
  const [offset, setOffset] = useState(0);

  useEffect(() => {
    if (reduce) return;
    const id = window.setInterval(() => setOffset((o) => (o + 1) % notifications.length), FEED_MS);
    return () => window.clearInterval(id);
  }, [reduce]);

  const feed = [...notifications.slice(offset), ...notifications.slice(0, offset)];

  return (
    <motion.ul
      className={styles.banners}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.5 }}
      variants={{ visible: { transition: { staggerChildren: 0.35, delayChildren: 0.2 } } }}
    >
      {feed.map((n) => (
        <motion.li
          layout={!reduce}
          key={n.title}
          className={styles.banner}
          variants={{ hidden: { opacity: 0, x: -24, filter: "blur(6px)" }, visible: { opacity: 1, x: 0, filter: "blur(0px)" } }}
          transition={{ duration: 0.8, ease }}
        >
          <Image src="/app-icon.png" alt="Tesseract" width={38} height={38} className={styles.bannerIcon} />
          <div className={styles.bannerContent}>
            <div className={styles.bannerHeader}>
              <span className={styles.appName}>TESSERACT</span>
              <span className={styles.time}>{n.time}</span>
            </div>
            <strong className={styles.bannerTitle}>{n.title}</strong>
            <p className={styles.bannerBody}>{n.body}</p>
          </div>
        </motion.li>
      ))}
    </motion.ul>
  );
}

function BuildTracker() {
  const running = buildStages.find((s) => s.state === "running");

  return (
    <motion.div
      className={styles.tracker}
      initial={{ opacity: 0, y: 12, filter: "blur(6px)" }}
      whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      viewport={{ once: true, amount: 0.5 }}
      transition={{ duration: 1, delay: 0.4, ease }}
    >
      <div className={styles.trackerHead}>
        <strong className={styles.trackerTitle}>Build running</strong>
        <span className={styles.trackerSub}>
          {running ? `${running.label} · ${running.time}` : build.target}
        </span>
      </div>

      <div className={styles.trackerRail}>
        <span className={styles.trackerLine}>
          <motion.span
            initial={{ scaleX: 0 }}
            whileInView={{ scaleX: build.progress / 100 }}
            viewport={{ once: true }}
            transition={{ duration: 2, delay: 0.8, ease }}
          />
        </span>
        {buildStages.map((stage, i) => (
          <span key={stage.label} className={styles.trackerNode} data-state={stage.state}>
            <svg viewBox="0 0 24 24" aria-hidden>
              {stageIcons[i]}
            </svg>
          </span>
        ))}
      </div>

      <div className={styles.trackerFoot}>
        <span className={styles.trackerWho}>
          <Image src="/app-icon.png" alt="" width={22} height={22} className={styles.trackerAvatar} />
          Tesseract
        </span>
        <span className={styles.trackerActions} aria-hidden>
          <i>
            <svg viewBox="0 0 24 24">
              <path d="M9 6v12M15 6v12" />
            </svg>
          </i>
          <i>
            <svg viewBox="0 0 24 24">
              <rect x="7" y="7" width="10" height="10" rx="2" />
            </svg>
          </i>
        </span>
      </div>
    </motion.div>
  );
}

function CountUp({ to }: { to: number }) {
  const ref = useRef<HTMLElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.5 });
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (!inView) return;
    const controls = animate(0, to, {
      duration: 2,
      delay: 0.8,
      ease,
      onUpdate: (v) => setValue(Math.round(v)),
    });
    return () => controls.stop();
  }, [inView, to]);

  return (
    <em ref={ref} className={styles.activityProgress}>
      {value}%
    </em>
  );
}

export default function InboxVisual() {
  return (
    <Panel>
      <div className={styles.inbox}>
        <Notifications />

        <div className={styles.inboxPhone}>
          <Device shot={shots.inboxDark} width="100%" />
        </div>

        <motion.div
          className={styles.activityCol}
          initial={{ opacity: 0, y: 24, filter: "blur(6px)" }}
          whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          viewport={{ once: true, amount: 0.5 }}
          transition={{ duration: 1, delay: 0.4, ease }}
        >
          <BuildTracker />
          <div className={styles.activity}>
            <div className={styles.activityTop}>
              <Image src="/app-icon.png" alt="Tesseract" width={40} height={40} className={styles.activityIcon} />
              <div className={styles.activityInfo}>
                <strong className={styles.activityTitle}>Android release build</strong>
                <span className={styles.activityMeta}>{build.project} · Gradle</span>
              </div>
              <CountUp to={build.progress} />
            </div>
            <div className={styles.activityTrack}>
              <motion.span
                initial={{ scaleX: 0 }}
                whileInView={{ scaleX: build.progress / 100 }}
                viewport={{ once: true }}
                transition={{ duration: 2, delay: 0.8, ease }}
              />
            </div>
          </div>
        </motion.div>
      </div>
    </Panel>
  );
}
