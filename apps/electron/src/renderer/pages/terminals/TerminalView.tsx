import "@xterm/xterm/css/xterm.css";
import type { CSSProperties, MouseEvent } from "react";
import { useTerminalView } from "../../features/terminals/hooks/use-terminal-view";
import { cx } from "../../lib/cx";
import styles from "./TerminalView.module.css";

export interface TerminalViewProps {
  id: string;
  visible: boolean;
  focused?: boolean;
  background: string;
  className?: string;
  style?: CSSProperties;
  onContextMenu(event: MouseEvent<HTMLDivElement>): void;
  onActivate?(id: string): void;
}

export function TerminalView({ id, visible, focused = visible, background, className, style, onContextMenu, onActivate }: TerminalViewProps) {
  const ref = useTerminalView(id, visible, focused);
  const activate = onActivate ? () => onActivate(id) : undefined;
  return (
    <div
      className={cx(styles.view, className)}
      data-terminal-pane={id}
      data-visible={visible || undefined}
      aria-hidden={!visible || undefined}
      style={{ ...style, background }}
      onContextMenu={onContextMenu}
      onMouseDownCapture={activate}
      onFocusCapture={activate}
    >
      <div ref={ref} className={styles.host} data-terminal-id={id} />
    </div>
  );
}
