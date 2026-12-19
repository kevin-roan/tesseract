import { View } from "react-native";
import { XIcon } from "phosphor-react-native";

import IconButton from "@/components/ui/icon-button";
import TextField from "@/components/ui/text-field";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import { RUN_COPY, type DefineRow as DefineRowValue } from "../../utils/run";
import createStyles from "./styles";

export type DefineRowProps = {
  row: DefineRowValue;
  disabled?: boolean;
  onChange: (id: number, field: "key" | "value", text: string) => void;
  onRemove: (id: number) => void;
};

const DefineRow = ({ row, disabled, onChange, onRemove }: DefineRowProps) => {
  const { styles } = useThemeStyles(createStyles);
  return (
    <View style={styles.root}>
      <View style={styles.key}>
        <TextField
          mono
          autoCapitalize="none"
          autoCorrect={false}
          editable={!disabled}
          placeholder={RUN_COPY.keyPlaceholder}
          value={row.key}
          onChangeText={(text) => onChange(row.id, "key", text)}
        />
      </View>
      <View style={styles.value}>
        <TextField
          mono
          autoCapitalize="none"
          autoCorrect={false}
          editable={!disabled}
          placeholder={RUN_COPY.valuePlaceholder}
          value={row.value}
          onChangeText={(text) => onChange(row.id, "value", text)}
        />
      </View>
      <IconButton icon={XIcon} label={RUN_COPY.removeDefine} disabled={disabled} onPress={() => onRemove(row.id)} />
    </View>
  );
};

export default DefineRow;
