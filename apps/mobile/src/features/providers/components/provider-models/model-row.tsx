import { View } from "react-native";
import { EyeIcon, EyeSlashIcon, StarIcon } from "phosphor-react-native";
import type { ProviderModel } from "@tesseract/protocol";

import IconButton from "@/components/ui/icon-button";
import Row from "@/components/ui/row";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import { PROVIDER_COPY } from "../../utils/content";
import { modelDetail } from "../../utils/models";
import createStyles from "./styles";

export type ModelRowProps = {
  model: ProviderModel;
  disabled: boolean;
  onMenu: (id: string) => void;
  onFavorite: (id: string) => void;
  onHide: (id: string) => void;
};

const ModelRow = ({ model, disabled, onMenu, onFavorite, onHide }: ModelRowProps) => {
  const { styles } = useThemeStyles(createStyles);
  const { id, label, favorite, hidden } = model;
  return (
    <View style={styles.line}>
      <View style={styles.row}>
        <Row title={label} subtitle={modelDetail(model)} onPress={() => onMenu(id)} testID={`provider-model-${id}`} />
      </View>
      <IconButton
        icon={StarIcon}
        color={favorite ? "accentStrong" : "textTertiary"}
        active={favorite}
        label={favorite ? PROVIDER_COPY.modelUnfavorite(label) : PROVIDER_COPY.modelFavorite(label)}
        disabled={disabled}
        onPress={() => onFavorite(id)}
      />
      <IconButton
        icon={hidden ? EyeSlashIcon : EyeIcon}
        color={hidden ? "textTertiary" : "textSecondary"}
        label={hidden ? PROVIDER_COPY.modelShow(label) : PROVIDER_COPY.modelHide(label)}
        disabled={disabled}
        onPress={() => onHide(id)}
      />
    </View>
  );
};

export default ModelRow;
