import { useId, type ReactNode } from "react";
import { Floating } from "../../../components/ActionMenu";
import { useChoiceDropdown, type ChoiceOption } from "../../../components/ChoiceDropdown";
import { Icon } from "../../../components/Icon";
import { Tooltip } from "../../../components/Tooltip";
import { cx } from "../../../lib/cx";
import type { IconName } from "../../../theme/icons";
import styles from "./Chats.module.css";

export interface FilterMenuOption<T extends string = string> extends ChoiceOption<T> {
  leading?: ReactNode;
  count?: number | null;
}

export interface FilterMenuProps<T extends string = string> {
  options: readonly FilterMenuOption<T>[];
  value: NoInfer<T>;
  onChange(id: NoInfer<T>): void;
  label: string;
  icon?: IconName;
  prefix?: string;
  active?: boolean;
  /** Options name projects: blank in incognito. */
  redact?: boolean;
  className?: string;
}

export function FilterMenu<T extends string = string>({
  options,
  value,
  onChange,
  label,
  icon,
  prefix,
  active = false,
  redact = false,
  className,
}: FilterMenuProps<T>) {
  const listId = useId();
  const menu = useChoiceDropdown(options, value, onChange);
  const selected = options.find((option) => option.id === menu.selected);
  return (
    <>
      <Tooltip label={menu.isOpen ? null : label}>
        <button
          ref={menu.triggerRef}
          type="button"
          aria-label={selected ? `${label}: ${selected.label}` : label}
          aria-haspopup="listbox"
          aria-expanded={menu.isOpen}
          aria-controls={menu.isOpen ? listId : undefined}
          disabled={options.length === 0}
          data-open={menu.isOpen || undefined}
          data-active={active || undefined}
          className={cx(styles.menuTrigger, className)}
          onClick={menu.toggle}
          onKeyDown={menu.onTriggerKeyDown}
        >
          {selected?.leading ?? (icon ? <Icon name={icon} className={styles.menuIcon} /> : null)}
          {prefix ? <span className={styles.menuPrefix}>{prefix}</span> : null}
          <span className={styles.menuLabel} data-private={redact ? "" : undefined}>
            {selected?.label ?? label}
          </span>
          <Icon name="caret-down" className={styles.menuCaret} />
        </button>
      </Tooltip>
      <Floating
        open={menu.isOpen}
        anchor={menu.anchor}
        onClose={menu.close}
        role="listbox"
        id={listId}
        ariaLabel={label}
        minWidth={menu.width}
        ignoreRef={menu.triggerRef}
      >
        {options.map((option) => {
          const checked = option.id === menu.selected;
          return (
            <button
              key={option.id}
              type="button"
              role="option"
              tabIndex={-1}
              aria-selected={checked}
              data-selected={checked || undefined}
              className={styles.menuItem}
              onClick={() => menu.pick(option.id)}
            >
              {option.leading}
              <span className={styles.menuLabel} data-private={redact ? "" : undefined}>
                {option.label}
              </span>
              {option.count === null || option.count === undefined ? null : <span className={styles.menuCount}>{option.count}</span>}
              <Icon name="check" className={cx(styles.menuCheck, checked && styles.menuCheckVisible)} />
            </button>
          );
        })}
      </Floating>
    </>
  );
}
