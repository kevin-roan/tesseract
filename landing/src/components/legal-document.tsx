import Footer from "@/components/footer";
import Nav from "@/components/nav";
import PageHeader from "@/components/page-header";

import styles from "./legal-document.module.css";

export type LegalSection = { id: string; title: string; body: string[] };

export type LegalDoc = {
  title: string;
  updated: string;
  lead: string;
  sections: LegalSection[];
};

export default function LegalDocument({ doc }: { doc: LegalDoc }) {
  return (
    <>
      <Nav />
      <main>
        <PageHeader eyebrow="Legal" title={doc.title} lead={doc.lead} meta={`Last updated ${doc.updated}`} />
        <div className={`container ${styles.layout}`}>
          <nav className={styles.toc} aria-label="On this page">
            <span className={styles.tocTitle}>On this page</span>
            <ol>
              {doc.sections.map((section) => (
                <li key={section.id}>
                  <a href={`#${section.id}`}>{section.title}</a>
                </li>
              ))}
            </ol>
          </nav>
          <article className={styles.body}>
            {doc.sections.map((section, i) => (
              <section key={section.id} id={section.id} className={styles.section}>
                <h2>
                  <span className={styles.index}>{String(i + 1).padStart(2, "0")}</span>
                  {section.title}
                </h2>
                {section.body.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
                {section.id === "contact" ? (
                  <a href="/support" className={styles.link}>
                    Go to support
                  </a>
                ) : null}
              </section>
            ))}
          </article>
        </div>
      </main>
      <Footer />
    </>
  );
}
