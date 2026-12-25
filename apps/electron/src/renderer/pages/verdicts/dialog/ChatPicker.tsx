import { useRef, type KeyboardEvent } from "react";
import { ActionButton } from "../../../components/ActionButton";
import { Checkbox } from "../../../components/Checkbox";
import { ChoiceDropdown } from "../../../components/ChoiceDropdown";
import { ForkedFrom } from "../../../components/ForkedFrom";
import { OverlayScrollbar } from "../../../components/OverlayScrollbar";
import { SearchField } from "../../../components/SearchField";
import { SegmentedControl } from "../../../components/SegmentedControl";
import { Spinner } from "../../../components/Spinner";
import { Text } from "../../../components/Text";
import { formatRelativeTime } from "../../../features/agents/format";
import { projectName, type ProjectNames } from "../../../features/agents/model";
import { useChatPicker } from "../../../features/verdicts/hooks/use-chat-picker";
import { CHAT_PICKER_LABELS as L } from "../../../features/verdicts/labels";
import type { ChatChoice } from "../../../features/verdicts/types";
import styles from "./ChatPicker.module.css";

export interface ChatPickerProps {
  choices: readonly ChatChoice[];
  selected: readonly string[];
  names: ProjectNames;
  /** Project the list starts filtered to; null starts with every project. */
  initialProject: string | null;
  error?: string;
  onToggle(id: string): void;
  onClear(): void;
}

function keepEnterFromSubmitting(event: KeyboardEvent<HTMLElement>) {
  if (event.key === "Enter") event.preventDefault();
}

export function ChatPicker({ choices, selected, names, initialProject, error, onToggle, onClear }: ChatPickerProps) {
  const { filters, chats, projects, statuses, showProject, setFilter } = useChatPicker(choices, names, initialProject, selected);
  const listRef = useRef<HTMLDivElement>(null);
  return (
    <>
      <div className={styles.header}>
        <Text variant="label" className={styles.title}>
          {L.title}
        </Text>
        {selected.length > 0 ? (
          <>
            <Text variant="caption" color="text-secondary" tabular>
              {L.selected(selected.length)}
            </Text>
            <ActionButton variant="link" size="sm" className={styles.clear} label={L.clear} onClick={onClear} />
          </>
        ) : null}
      </div>
      <div className={styles.search} onKeyDown={keepEnterFromSubmitting}>
        <SearchField className={styles.query} value={filters.query} onChange={(query) => setFilter({ query })} placeholder={L.search} />
        <ChoiceDropdown
          redact
          className={styles.projects}
          options={projects}
          value={filters.project}
          onChange={(project) => setFilter({ project })}
          ariaLabel={L.project}
        />
      </div>
      <div className={styles.filters}>
        <SegmentedControl scrollable tone="dialog" options={statuses} value={filters.status} onChange={(status) => setFilter({ status })} ariaLabel={L.status} />
      </div>
      {error ? (
        <div role="alert">
          <Text variant="caption" color="danger">
            {error}
          </Text>
        </div>
      ) : null}
      <div className={styles.frame}>
        <div ref={listRef} role="group" aria-label={L.list} className={styles.list}>
          {chats.map((chat) => (
            <Checkbox
              key={chat.id}
              className={styles.row}
              label={chat.title}
              title={chat.title}
              checked={selected.includes(chat.id)}
              onChange={() => onToggle(chat.id)}
              description={
                showProject || chat.fork ? (
                  <span className={styles.meta}>
                    {showProject ? (
                      <Text variant="caption" color="text-tertiary" redact className={styles.project}>
                        {projectName(chat.projectId, names)}
                      </Text>
                    ) : null}
                    <ForkedFrom fork={chat.fork} />
                  </span>
                ) : null
              }
              trailing={
                <span className={styles.time}>
                  {chat.running ? <Spinner size={12} label={L.running} /> : null}
                  <Text variant="caption" color={chat.errored ? "danger" : chat.running ? "text-secondary" : "text-tertiary"} tabular>
                    {chat.running ? L.running : chat.errored ? L.errored : formatRelativeTime(chat.activeAt)}
                  </Text>
                </span>
              }
            />
          ))}
          {chats.length === 0 ? (
            <Text variant="bodySmall" color="text-tertiary" className={styles.empty}>
              {choices.length > 0 ? L.empty : L.none}
            </Text>
          ) : null}
        </div>
        <OverlayScrollbar target={listRef} />
      </div>
    </>
  );
}
