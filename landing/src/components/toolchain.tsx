import styles from "./toolchain.module.css";

export default function Toolchain() {
  return (
    <section className={styles.root} aria-label="Works with your toolchain">
      <p className={styles.caption}>
        Works with the stack you already ship. <span>Android, Electron, web and more.</span>
      </p>
    </section>
  );
}
