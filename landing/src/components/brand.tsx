import { site } from "@/content/site";

import styles from "./brand.module.css";

export default function Brand() {
  return (
    <a href="/#top" className={styles.root} aria-label={site.name}>
      {site.name}
    </a>
  );
}
