import { MagnifyingGlassIcon, XCircleIcon } from "phosphor-react-native";

import { useAppTheme } from "@/hooks/use-app-theme";
import { IconSize } from "@/theme";

import IconButton from "../icon-button";
import TextField from "../text-field";

export type SearchFieldProps = {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
  clearLabel?: string;
  testID?: string;
};

const SearchField = ({ value, onChangeText, placeholder = "Search", autoFocus, clearLabel = "Clear search", testID }: SearchFieldProps) => {
  const { colors } = useAppTheme();
  return (
    <TextField
      accessibilityRole="search"
      accessibilityLabel={placeholder}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      autoFocus={autoFocus}
      returnKeyType="search"
      leading={<MagnifyingGlassIcon size={IconSize.sm} color={colors.textTertiary} />}
      trailing={value ? <IconButton compact icon={XCircleIcon} label={clearLabel} onPress={() => onChangeText("")} /> : undefined}
      testID={testID}
    />
  );
};

export default SearchField;
