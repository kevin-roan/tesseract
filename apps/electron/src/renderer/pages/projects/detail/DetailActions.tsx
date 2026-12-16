import type { ReactNode } from "react";
import { ActionButton } from "../../../components/ActionButton";
import { ActionGroup } from "../../../components/ActionGroup";
import { PROJECTS_ICONS } from "../../../features/projects/constants";
import { DETAIL_LABELS } from "../../../features/projects/labels";
import type { DisplayButtonModel } from "../../../features/projects/types";

export interface DetailActionsProps {
  hostRuntime?: boolean;
  /** The fallback display button; off on direct access and without the sandbox feature. */
  showDisplay?: boolean;
  display: DisplayButtonModel;
  /** The emulator button, shown in place of the display button (also on direct access). */
  displaySlot: ReactNode;
  hostSlot?: ReactNode;
  onClaudeTerminal(): void;
  onShell(): void;
  onDisplay(): void;
}

export function DetailActions({
  hostRuntime = false,
  showDisplay = !hostRuntime,
  display,
  displaySlot,
  hostSlot,
  onClaudeTerminal,
  onShell,
  onDisplay,
}: DetailActionsProps) {
  return (
    <>
      <ActionGroup label={hostRuntime ? DETAIL_LABELS.directGroup : DETAIL_LABELS.sandboxGroup} icon={hostRuntime ? PROJECTS_ICONS.folder : PROJECTS_ICONS.sandbox}>
        <ActionButton size="sm" icon={PROJECTS_ICONS.terminal} label={DETAIL_LABELS.claudeTerminal} onClick={onClaudeTerminal} />
        <ActionButton size="sm" icon={PROJECTS_ICONS.terminal} label={DETAIL_LABELS.shell} onClick={onShell} />
        {displaySlot ??
          (showDisplay ? (
            <ActionButton
              size="sm"
              icon={display.icon}
              label={display.label}
              disabled={display.disabled}
              tooltip={display.tooltip ?? undefined}
              onClick={onDisplay}
            />
          ) : null)}
      </ActionGroup>
      {hostSlot}
    </>
  );
}
