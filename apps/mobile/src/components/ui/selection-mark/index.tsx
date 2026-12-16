import { CheckCircleIcon, CircleIcon } from "phosphor-react-native";

import { useAppTheme } from "@/hooks/use-app-theme";
import { IconSize } from "@/theme";

export type SelectionMarkProps = {
  selected: boolean;
  testID?: string;
};

const SelectionMark = ({ selected, testID }: SelectionMarkProps) => {
  const { colors } = useAppTheme();
  return selected ? (
    <CheckCircleIcon size={IconSize.md} weight="fill" color={colors.accentStrong} testID={testID} />
  ) : (
    <CircleIcon size={IconSize.md} color={colors.textTertiary} testID={testID} />
  );
};

export default SelectionMark;
