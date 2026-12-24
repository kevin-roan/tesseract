import { EyeOff } from "lucide-react";
import type { ProviderModel } from "@tesseract/protocol";
import { IconButton } from "../../../../components/IconButton";
import { StatusBadge } from "../../../../components/StatusBadge";
import { Text } from "../../../../components/Text";
import { MODEL_BUTTON_SIZE } from "../constants";
import { MODEL_LABELS as L } from "../labels";
import { modelDetail } from "./model";
import styles from "./Models.module.css";

export interface ModelRowProps {
  model: ProviderModel;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onFavorite(): void;
  onToggleHidden(): void;
  onMove(step: -1 | 1): void;
  onRemove(): void;
}

export function ModelRow({ model, canMoveUp, canMoveDown, onFavorite, onToggleHidden, onMove, onRemove }: ModelRowProps) {
  const { label } = model;
  return (
    <li data-model={model.id} data-hidden={model.hidden || undefined} className={styles.model}>
      <IconButton
        icon="favorite"
        label={L.favorite(label)}
        size={MODEL_BUTTON_SIZE}
        toggle
        checked={model.favorite}
        className={model.favorite ? styles.favorite : undefined}
        onClick={onFavorite}
      />
      <div className={styles.text}>
        <span className={styles.name}>
          <Text variant="bodySmall" title={model.id}>
            {label}
          </Text>
          {model.custom ? <StatusBadge label={L.custom} /> : null}
          {model.hidden ? (
            <Text variant="caption" color="text-tertiary">
              {L.hidden}
            </Text>
          ) : null}
        </span>
        <Text variant="caption" color="text-tertiary">
          {modelDetail(model)}
        </Text>
      </div>
      <div className={styles.buttons}>
        <IconButton icon="send" label={L.up(label)} size={MODEL_BUTTON_SIZE} data-move="-1" disabled={!canMoveUp} onClick={() => onMove(-1)} />
        <IconButton icon="down" label={L.down(label)} size={MODEL_BUTTON_SIZE} data-move="1" disabled={!canMoveDown} onClick={() => onMove(1)} />
        <IconButton icon={model.hidden ? EyeOff : "view-only"} label={L.show(label)} size={MODEL_BUTTON_SIZE} toggle checked={!model.hidden} onClick={onToggleHidden} />
        {model.custom ? <IconButton icon="delete" label={L.remove(label)} size={MODEL_BUTTON_SIZE} onClick={onRemove} /> : null}
      </div>
    </li>
  );
}
