import { FileBraces } from "lucide-react";
import { ActionButton } from "../../../components/ActionButton";
import { IconButton } from "../../../components/IconButton";
import { SearchField } from "../../../components/SearchField";
import { KEYBINDINGS_LABELS as L } from "./labels";
import styles from "./Keybindings.module.css";

export interface KeybindingsToolbarProps {
  query: string;
  onQueryChange(query: string): void;
  onAdd(): void;
  onEditJson(): void;
}

export function KeybindingsToolbar({ query, onQueryChange, onAdd, onEditJson }: KeybindingsToolbarProps) {
  return (
    <div role="group" aria-label={L.toolbar} className={styles.toolbar}>
      <SearchField value={query} onChange={onQueryChange} placeholder={L.search} className={styles.search} />
      <ActionButton size="dialog" icon="add" label={L.add} onClick={onAdd} />
      <IconButton icon={FileBraces} label={L.editJson} variant="bordered" size={28} onClick={onEditJson} />
    </div>
  );
}
