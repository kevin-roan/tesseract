import { LayoutGroup, motion } from "motion/react";
import { useCallback, useId, useMemo } from "react";
import { useRovingChoice } from "../../../components/SegmentedControl/use-roving-choice";
import { useSegmentScroll } from "../../../components/SegmentedControl/use-segment-scroll";
import { ALL_PROJECTS_KEY } from "../../../features/agents/constants";
import { LIST_LABELS } from "../../../features/agents/labels";
import type { ProjectFilterOption } from "../../../features/agents/model";
import { transition } from "../../../theme/motion";
import styles from "./ConversationList.module.css";

export interface ProjectFilterBarProps {
  options: readonly ProjectFilterOption[];
  value: string;
  onChange(projectFilter: string): void;
}

interface ProjectChip {
  id: string;
  label: string;
}

function useProjectChips(options: readonly ProjectFilterOption[], value: string, onChange: (id: string) => void) {
  const chips = useMemo<ProjectChip[]>(
    () => [
      { id: ALL_PROJECTS_KEY, label: LIST_LABELS.allProjects },
      ...options.map((option) => ({ id: option.id, label: option.label })),
    ],
    [options],
  );
  const ids = useMemo(() => chips.map((chip) => chip.id), [chips]);
  const select = useCallback(
    (id: string) => {
      if (id !== value) onChange(id);
    },
    [onChange, value],
  );
  const onKeyDown = useRovingChoice(ids, value, select);
  const scroll = useSegmentScroll(true, value);
  return { chips, select, onKeyDown, scroll };
}

export function ProjectFilterBar({ options, value, onChange }: ProjectFilterBarProps) {
  const group = useId();
  const { chips, select, onKeyDown, scroll } = useProjectChips(options, value, onChange);
  if (options.length < 2 && value === ALL_PROJECTS_KEY) return null;
  return (
    <div className={styles.projectFilter} data-private-section="">
      <LayoutGroup id={group}>
        <motion.div
          ref={scroll.ref}
          layoutScroll
          role="radiogroup"
          aria-label={LIST_LABELS.projectFilter}
          className={styles.chips}
          data-fade-start={scroll.fadeStart || undefined}
          data-fade-end={scroll.fadeEnd || undefined}
          onWheel={scroll.onWheel}
          onScroll={scroll.onScroll}
          onKeyDown={onKeyDown}
        >
          {chips.map((chip) => {
            const checked = chip.id === value;
            return (
              <button
                key={chip.id}
                type="button"
                role="radio"
                aria-checked={checked}
                tabIndex={checked ? 0 : -1}
                data-checked={checked || undefined}
                className={styles.chip}
                onClick={() => select(chip.id)}
              >
                {checked ? <motion.span layoutId="project-chip" className={styles.chipIndicator} transition={transition.normal} /> : null}
                <span className={styles.chipContent}>
                  {chip.label}
                </span>
              </button>
            );
          })}
        </motion.div>
      </LayoutGroup>
    </div>
  );
}
