import type { ReactNode } from "react";
import { IconButton } from "../../../components/IconButton";
import { ResizeHandle } from "../../../components/ResizeHandle";
import type { ProjectTerminalPanel } from "../../../features/terminals/hooks/use-project-terminal-panel";
import { PANEL_LABELS } from "../../../features/terminals/labels";
import { PANEL_SIZE, PROJECT_PANEL_PLACEHOLDER as PLACEHOLDER } from "../../../features/terminals/constants";
import { PANEL_PLACEMENTS, type PanelPlacement } from "../../../features/terminals/panel-model";
import type { IconName } from "../../../theme/icons";
import { useShortcutKeys } from "../../../app/shortcuts/use-keymap";
import { DeleteSessionDialog } from "../../terminals/DeleteSessionDialog";
import { TerminalStage } from "../../terminals/TerminalStage";
import { ZoomBadge } from "../../terminals/ZoomBadge";
import { TerminalList } from "./TerminalList";
import styles from "./TerminalDock.module.css";

const PLACEMENT_ICONS: Record<PanelPlacement, IconName> = {
  left: "panelLeft",
  bottom: "panelBottom",
  right: "panelRight",
};

export interface TerminalDockProps {
  panel: ProjectTerminalPanel;
  children: ReactNode;
}

export function TerminalDock({ panel, children }: TerminalDockProps) {
  return (
    <div ref={panel.dockRef} className={styles.dock} data-placement={panel.placement} data-zoom={panel.zoom ?? undefined}>
      <div ref={panel.mainRef} className={styles.main}>
        {children}
      </div>
      {panel.open ? <TerminalPanel panel={panel} /> : null}
      {panel.zoom ? <ZoomBadge onUnzoom={panel.unzoom} /> : null}
    </div>
  );
}

function TerminalPanel({ panel }: { panel: ProjectTerminalPanel }) {
  const { placement, actions, activeGroup } = panel;
  const side = placement !== "bottom";
  const size = side ? { width: panel.size } : { height: panel.size };
  const shortcut = useShortcutKeys();
  return (
    <aside className={styles.panel} style={panel.zoom === "terminal" ? undefined : size} aria-label={PANEL_LABELS.region}>
      <ResizeHandle
        width={panel.size}
        bounds={panel.bounds}
        defaultWidth={PANEL_SIZE[placement].default}
        axis={side ? "x" : "y"}
        reverse={placement !== "left"}
        label={PANEL_LABELS.resize}
        onResize={panel.setSize}
        onCommit={panel.setSize}
      />
      <div className={styles.body}>
        <TerminalStage
          stageRef={panel.stageRef}
          attached={panel.attached}
          selectedId={panel.activeId}
          background={panel.background}
          banner={panel.banner}
          creating={panel.creating}
          contextMenu={panel.contextMenu}
          placeholder={PLACEHOLDER}
          layout={panel.layout}
          onActivate={panel.activate}
          onBannerAction={panel.onBannerAction}
          onPrimary={() => panel.launch(PLACEHOLDER.primaryKind)}
          onSecondary={() => PLACEHOLDER.secondaryKind && panel.launch(PLACEHOLDER.secondaryKind)}
        />
        {panel.listHidden ? (
          <div className={styles.floatingTools}>
            <IconButton icon="chevron-left" label={PANEL_LABELS.showList} size={24} onClick={panel.toggleList} />
            <IconButton icon="close" label={PANEL_LABELS.hide} shortcut={shortcut("terminalToggle")} size={24} onClick={panel.hide} />
          </div>
        ) : (
          <div className={styles.side}>
            <div className={styles.tools}>
              <IconButton icon="splitRight" label={PANEL_LABELS.splitRight} shortcut={shortcut("splitRight")} size={24} disabled={!panel.canSplit} onClick={() => panel.split("row")} />
              <IconButton icon="splitDown" label={PANEL_LABELS.splitDown} shortcut={shortcut("splitDown")} size={24} disabled={!panel.canSplit} onClick={() => panel.split("column")} />
              <IconButton icon="add" label={PANEL_LABELS.newShell} shortcut={shortcut("shellNew")} size={24} disabled={panel.creating} onClick={() => panel.launch("shell")} />
              <IconButton icon="delete" label={PANEL_LABELS.kill} shortcut={shortcut("paneClose")} size={24} disabled={!panel.activeId} onClick={panel.kill} />
              {PANEL_PLACEMENTS.filter((next) => next !== placement).map((next) => (
                <IconButton key={next} icon={PLACEMENT_ICONS[next]} label={PANEL_LABELS.dock[next]} size={24} onClick={() => panel.setPlacement(next)} />
              ))}
              <IconButton icon="collapse" label={PANEL_LABELS.hideList} size={24} onClick={panel.toggleList} />
              <IconButton icon="close" label={PANEL_LABELS.hide} shortcut={shortcut("terminalToggle")} size={24} onClick={panel.hide} />
            </div>
            <TerminalList
              groups={panel.groups}
              activeId={panel.activeId}
              activeGroupId={activeGroup?.id ?? null}
              onSelect={actions.select}
              onClose={actions.requestClose}
            />
          </div>
        )}
      </div>
      <DeleteSessionDialog target={panel.confirm} onConfirm={panel.confirmClose} onClose={panel.cancelConfirm} />
    </aside>
  );
}
