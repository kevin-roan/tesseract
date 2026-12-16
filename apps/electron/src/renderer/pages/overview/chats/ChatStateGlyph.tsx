import { Icon } from "../../../components/Icon";
import { Spinner } from "../../../components/Spinner";
import { stateGlyph } from "../../../features/agents/model";
import type { ChatRowItem } from "../../../features/overview/chats-types";
import { STATE_SPINNER_SIZE } from "./constants";
import styles from "./Chats.module.css";

export interface ChatStateGlyphProps {
  state: ChatRowItem["state"];
  label: string;
}

export function ChatStateGlyph({ state, label }: ChatStateGlyphProps) {
  const glyph = stateGlyph(state);
  return (
    <span className={styles.glyph} role="img" aria-label={label} data-state={state}>
      {glyph.kind === "spinner" ? <Spinner size={STATE_SPINNER_SIZE} /> : <Icon name={glyph.icon} color={glyph.color} />}
    </span>
  );
}
