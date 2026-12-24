import { footer, site } from "@/content/site";

import Brand from "./brand";
import Icon from "./icon";
import styles from "./footer.module.css";

export default function Footer() {
  return (
    <footer className={styles.root}>
      <div className={`container ${styles.inner}`}>
        <div className={styles.brand}>
          <Brand />
          <span>
            © {new Date().getFullYear()} {site.name}
          </span>
          <div className={styles.author}>
            Created by{" "}
            <a
              href={footer.author.href}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.authorLink}
            >
              {footer.author.name}
            </a>
          </div>
          <a
            href={footer.author.coffeeHref}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.coffeeBtn}
          >
            <Icon name="coffee" size={16} />
            <span>Buy me a coffee</span>
          </a>
        </div>
        {footer.columns.map((column) => (
          <nav key={column.title} className={styles.column} aria-label={column.title}>
            <h4>{column.title}</h4>
            {column.links.map((link) => (
              <a
                key={link.label}
                href={link.href}
                {...(link.href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              >
                {link.label}
              </a>
            ))}
          </nav>
        ))}
      </div>
      <div className={`container ${styles.bottom}`}>
        <span>{footer.note}</span>
        <nav className={styles.legal} aria-label="Legal">
          {footer.legal.map((link) => (
            <a key={link.href} href={link.href}>
              {link.label}
            </a>
          ))}
        </nav>
        <span>
          Developed by{" "}
          <a href={footer.author.href} target="_blank" rel="noopener noreferrer">
            {footer.author.name}
          </a>
        </span>
      </div>
    </footer>
  );
}
