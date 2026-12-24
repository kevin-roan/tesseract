import type { Metadata } from "next";

import Footer from "@/components/footer";
import Icon from "@/components/icon";
import Nav from "@/components/nav";
import PageHeader from "@/components/page-header";
import Reveal from "@/components/reveal";
import { support } from "@/content/site";

import styles from "./support.module.css";

export const metadata: Metadata = {
  title: "Support · Tesseract",
  description: "Get help with Tesseract: report a bug, request a feature or troubleshoot your sandbox.",
  alternates: { canonical: "/support" },
};

export default function SupportPage() {
  return (
    <>
      <Nav />
      <main>
        <PageHeader eyebrow="Help" title={support.title} lead={support.lead} />

        <section className="container">
          <Reveal className={styles.channels}>
            {support.channels.map((channel) => (
              <a
                key={channel.title}
                href={channel.href}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.channel}
              >
                <Icon name={channel.icon} size={20} className={styles.channelIcon} />
                <h2>{channel.title}</h2>
                <p>{channel.body}</p>
                <span className={styles.channelAction}>
                  {channel.action}
                  <Icon name="arrow" size={14} strokeWidth={2} />
                </span>
              </a>
            ))}
          </Reveal>
          {support.email ? (
            <Reveal className={styles.email} delay={0.05}>
              <span>Prefer email?</span>
              <a href={`mailto:${support.email}`}>{support.email}</a>
            </Reveal>
          ) : null}
        </section>

        <section className={`container ${styles.section}`}>
          <Reveal className={styles.sectionHead}>
            <h2>Common issues</h2>
          </Reveal>
          <div className={styles.faq}>
            {support.faq.map((item, i) => (
              <Reveal key={item.q} delay={i * 0.04} amount={0.1}>
                <details className={styles.item}>
                  <summary>
                    <span>{item.q}</span>
                    <Icon name="plus" size={16} strokeWidth={1.8} className={styles.toggle} />
                  </summary>
                  <p>{item.a}</p>
                </details>
              </Reveal>
            ))}
          </div>
        </section>

        <section className={`container ${styles.section}`}>
          <Reveal className={styles.checklist}>
            <div>
              <h2>Before you open an issue</h2>
              <p>Include these and we can usually help on the first reply.</p>
            </div>
            <ul>
              {support.checklist.map((line) => (
                <li key={line}>
                  <Icon name="check" size={16} strokeWidth={2} className={styles.check} />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </Reveal>
        </section>
      </main>
      <Footer />
    </>
  );
}
