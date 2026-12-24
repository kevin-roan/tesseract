import { cta, downloads } from "@/content/site";

import Icon from "./icon";
import Reveal from "./reveal";
import styles from "./download.module.css";

export default function Download() {
  return (
    <section id="download" className={styles.root}>
      <div className={styles.glow} />
      <div className="container">
        <Reveal className={styles.head}>
          <h2>
            {cta.title.map((line) => (
              <span key={line}>{line}</span>
            ))}
          </h2>
        </Reveal>
        <Reveal className={styles.grid} delay={0.1}>
          {downloads.map((d) => {
            const available = Boolean(d.href);
            const Tag = available ? "a" : "div";
            return (
              <Tag
                key={d.id}
                className={`${styles.tile} ${available ? "" : styles.soon}`}
                {...(available ? { href: d.href, target: "_blank", rel: "noopener noreferrer" } : {})}
              >
                <Icon name={d.icon} size={20} className={styles.icon} />
                <span className={styles.label}>{d.label}</span>
                <span className={styles.detail}>{available ? d.detail : cta.soon}</span>
                {available ? (
                  <span className={`${styles.action} ${styles[d.tone]}`}>
                    <Icon name={d.icon} size={16} />
                    <span>{d.action}</span>
                  </span>
                ) : (
                  <Icon name="lock" size={14} className={styles.arrow} />
                )}
              </Tag>
            );
          })}
        </Reveal>
      </div>
    </section>
  );
}
