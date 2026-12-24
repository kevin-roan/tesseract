"use client";

import { useEffect, useRef, useState } from "react";
import { sections } from "@/content/site";
import Icon from "./icon";
import styles from "./section-label.module.css";

type SectionLabelProps = {
  index?: string;
  label: string;
  href?: string;
};

export default function SectionLabel({ label }: SectionLabelProps) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLLIElement>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <nav className={styles.root} aria-label="Breadcrumb">
      <ol className={styles.list}>
        <li className={styles.item}>
          <a href="/#top" className={styles.link}>
            Home
          </a>
        </li>

        <li className={styles.separator} aria-hidden>
          <Icon name="chevron" size={12} strokeWidth={2} />
        </li>

        <li className={styles.item} ref={menuRef}>
          <button
            type="button"
            className={styles.ellipsis}
            onClick={() => setOpen((prev) => !prev)}
            aria-expanded={open}
            aria-label="Show sections"
          >
            <Icon name="ellipsis" size={14} strokeWidth={2.4} />
          </button>

          {open && (
            <div className={styles.dropdown} role="menu">
              {sections.map((sec) => (
                <a
                  key={sec.id}
                  href={`#${sec.id}`}
                  className={`${styles.dropdownItem} ${sec.label === label ? styles.dropdownActive : ""}`}
                  role="menuitem"
                  onClick={() => setOpen(false)}
                >
                  <span className={styles.dropdownIndex}>{sec.index}</span>
                  <span>{sec.label}</span>
                </a>
              ))}
            </div>
          )}
        </li>

        <li className={styles.separator} aria-hidden>
          <Icon name="chevron" size={12} strokeWidth={2} />
        </li>

        <li className={styles.item}>
          <span className={styles.current} aria-current="page">
            {label}
          </span>
        </li>
      </ol>
    </nav>
  );
}
