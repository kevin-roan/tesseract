import { ForkedFrom } from "../../../components/ForkedFrom";
import { useRef } from "react";
import { ActionButton } from "../../../components/ActionButton";
import { Checkbox } from "../../../components/Checkbox";
import { ChoiceDropdown } from "../../../components/ChoiceDropdown";
import { DialogShell } from "../../../components/DialogShell";
import { OverlayScrollbar } from "../../../components/OverlayScrollbar";
import { SearchField } from "../../../components/SearchField";
import { SegmentedControl } from "../../../components/SegmentedControl";
import { Spinner } from "../../../components/Spinner";
import { Text } from "../../../components/Text";
import { formatRelativeTime } from "../../../features/agents/format";
import { projectName, type ProjectNames } from "../../../features/agents/model";
import { CHAT_PICKER_WIDTH } from "../../../features/verdicts/constants";
import { useChatPicker } from "../../../features/verdicts/hooks/use-chat-picker";
import { CHAT_PICKER_LABELS as L } from "../../../features/verdicts/labels";
import type { ChatChoice } from "../../../features/verdicts/types";
import styles from "./ChatPickerDialog.module.css";

interface ChatPickerProps {
  choices: readonly ChatChoice[];
  selected: readonly string[];
  names: ProjectNames;
  /** Project the list starts filtered to; null starts with every project. */
  initialProject: string | null;
  onToggle(id: string): void;
}

export interface ChatPickerDialogProps extends ChatPickerProps {
  open: boolean;
  onClose(): void;
}

export function ChatPickerDialog({ open, onClose, ...picker }: ChatPickerDialogProps) {
  return (
    <DialogShell
      open={open}
      title={L.title}
      width={CHAT_PICKER_WIDTH}
      onClose={onClose}
      footerStart={
        <Text variant="caption" color="text-secondary" tabular>
          {L.selected(picker.selected.length)}
        </Text>
      }
      footerEnd={<ActionButton variant="primary" size="dialog" label={L.done} onClick={onClose} />}
    >
      <ChatPicker {...picker} />
    </DialogShell>
  );
}

function ChatPicker({ choices, selected, names, initialProject, onToggle }: ChatPickerProps) {
  const { filters, chats, projects, statuses, showProject, setFilter } = useChatPicker(choices, names, initialProject);
  const listRef = useRef<HTMLDivElement>(null);
  return (
    <>
      <SearchField value={filters.query} onChange={(query) => setFilter({ query })} placeholder={L.search} />
      <div className={styles.filters}>
        <SegmentedControl tone="dialog" options={statuses} value={filters.status} onChange={(status) => setFilter({ status })} ariaLabel={L.status} />
        <ChoiceDropdown redact options={projects} value={filters.project} onChange={(project) => setFilter({ project })} ariaLabel={L.project} />
      </div>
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
              trailing={
                <span className={styles.meta}>
                  <ForkedFrom fork={chat.fork} className={styles.fork} />
                  {showProject ? (
                    <Text variant="caption" color="text-tertiary" redact className={styles.project}>
                      {projectName(chat.projectId, names)}
                    </Text>
                  ) : null}
                  <span className={styles.time}>
                    {chat.running ? <Spinner size={12} label={L.running} /> : null}
                    <Text variant="caption" color={chat.errored ? "danger" : chat.running ? "text-secondary" : "text-tertiary"} tabular>
                      {chat.running ? L.running : chat.errored ? L.errored : formatRelativeTime(chat.activeAt)}
                    </Text>
                  </span>
                </span>
              }
            />
          ))}
          {chats.length === 0 ? (
            <Text variant="bodySmall" color="text-tertiary" className={styles.empty}>
              {L.empty}
            </Text>
          ) : null}
        </div>
        <OverlayScrollbar target={listRef} />
      </div>
    </>
  );
}
