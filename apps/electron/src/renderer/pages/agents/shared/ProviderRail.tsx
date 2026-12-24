import type { Provider } from "@tesseract/protocol";
import type { CSSProperties } from "react";
import { AgentLogo } from "../../../components/AgentLogo";
import { Icon } from "../../../components/Icon";
import { Tooltip } from "../../../components/Tooltip";
import { AGENT_MODEL_PICKER_LABELS as L } from "../../../features/agents/labels";
import { providerIssue } from "../../../features/agents/providers";
import { cx } from "../../../lib/cx";
import { FAVORITES_KEY, RAIL_GLYPH_SIZE } from "./constants";
import styles from "./AgentModelPicker.module.css";

export interface ProviderRailProps {
  providers: readonly Provider[];
  /** A provider id, or `FAVORITES_KEY`. */
  selected: string | null;
  favorites: boolean;
  onBrowse(key: string): void;
  onManage: (() => void) | null;
}

const accentStyle = ({ accentColor }: Provider) => (accentColor ? ({ "--provider-accent": accentColor } as CSSProperties) : undefined);

export function ProviderRail({ providers, selected, favorites, onBrowse, onManage }: ProviderRailProps) {
  return (
    <div className={styles.rail} role="group" aria-label={L.providers}>
      {favorites ? (
        <Tooltip label={L.favorites} placement="right">
          <button
            type="button"
            aria-label={L.favorites}
            aria-pressed={selected === FAVORITES_KEY}
            className={cx(styles.railButton, selected === FAVORITES_KEY && styles.railActive)}
            onClick={() => onBrowse(FAVORITES_KEY)}
          >
            <Icon name="favorite" size={RAIL_GLYPH_SIZE} />
          </button>
        </Tooltip>
      ) : null}
      {providers.map((provider) => {
        const issue = providerIssue(provider);
        return (
          <Tooltip key={provider.id} label={issue ? `${provider.name}: ${issue}` : provider.name} placement="right">
            <button
              type="button"
              aria-label={provider.name}
              aria-description={issue ?? undefined}
              aria-pressed={provider.id === selected}
              data-accent={provider.accentColor ? "" : undefined}
              style={accentStyle(provider)}
              className={cx(styles.railButton, provider.id === selected && styles.railActive, issue !== null && styles.railDimmed)}
              onClick={() => onBrowse(provider.id)}
            >
              <AgentLogo agent={provider.agent} size={RAIL_GLYPH_SIZE} />
            </button>
          </Tooltip>
        );
      })}
      {onManage ? (
        <Tooltip label={L.manage} placement="right">
          <button type="button" aria-label={L.manage} className={cx(styles.railButton, styles.railManage)} onClick={onManage}>
            <Icon name="settings" size={RAIL_GLYPH_SIZE} />
          </button>
        </Tooltip>
      ) : null}
    </div>
  );
}
