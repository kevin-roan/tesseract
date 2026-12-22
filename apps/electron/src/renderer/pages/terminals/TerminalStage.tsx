import type { Ref } from "react";
import { ActionMenu, type MenuSections } from "../../components/ActionMenu";
import { EmptyState } from "../../components/EmptyState";
import { useTerminalContextMenu } from "../../features/terminals/hooks/use-terminal-context-menu";
import { MENU_LABELS } from "../../features/terminals/labels";
import { paneBox, type PanelSplit } from "../../features/terminals/panel-model";
import type { BannerAction, BannerModel, PlaceholderModel } from "../../features/terminals/types";
import { SessionBanner } from "./SessionBanner";
import { TerminalView } from "./TerminalView";
import styles from "./TerminalStage.module.css";

export interface StageLayout {
  panes: readonly string[];
  split: PanelSplit;
  shares: readonly number[];
}

export interface TerminalStageProps {
  stageRef: Ref<HTMLDivElement>;
  attached: readonly string[];
  selectedId: string | null;
  background: string;
  banner: BannerModel | null;
  creating: boolean;
  contextMenu: MenuSections;
  placeholder: PlaceholderModel;
  layout?: StageLayout | null;
  onActivate?(id: string): void;
  onBannerAction(action: BannerAction): void;
  onPrimary(): void;
  onSecondary(): void;
}

export function TerminalStage({
  stageRef,
  attached,
  selectedId,
  background,
  banner,
  creating,
  contextMenu,
  placeholder,
  layout,
  onActivate,
  onBannerAction,
  onPrimary,
  onSecondary,
}: TerminalStageProps) {
  const menu = useTerminalContextMenu();
  const showPlaceholder = selectedId === null || !attached.includes(selectedId);
  return (
    <div ref={stageRef} className={styles.stage}>
      <div className={styles.views}>
        {attached.map((id) => {
          const index = layout ? layout.panes.indexOf(id) : -1;
          const tiled = layout !== null && layout !== undefined && index !== -1;
          return (
            <TerminalView
              key={id}
              id={id}
              visible={tiled || id === selectedId}
              focused={id === selectedId}
              background={background}
              className={tiled && index > 0 ? styles[layout.split === "row" ? "paneRight" : "paneBelow"] : undefined}
              style={tiled ? paneBox(index, layout.shares, layout.split) : undefined}
              onContextMenu={(event) => menu.onContextMenu(id, event)}
              onActivate={onActivate}
            />
          );
        })}
        {showPlaceholder ? (
          <div className={styles.placeholder} data-disabled={creating || undefined} inert={creating || undefined}>
            <EmptyState
              icon="terminal"
              title={placeholder.title}
              message={placeholder.message}
              actionLabel={placeholder.primaryLabel}
              onAction={onPrimary}
              secondaryLabel={placeholder.secondaryLabel ?? undefined}
              onSecondary={placeholder.secondaryLabel ? onSecondary : undefined}
            />
          </div>
        ) : null}
      </div>
      <SessionBanner banner={showPlaceholder ? null : banner} bannerKey={selectedId ?? ""} onAction={onBannerAction} />
      <ActionMenu anchor={menu.anchor} sections={contextMenu} onClose={menu.close} ariaLabel={MENU_LABELS.terminalMenu} />
    </div>
  );
}
