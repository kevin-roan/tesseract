import type { Icon } from "phosphor-react-native";

import IconButton from "../icon-button";

export type HeaderAction = {
  id: string;
  icon: Icon;
  label: string;
  onPress: () => void;
  badge?: boolean;
  disabled?: boolean;
  loading?: boolean;
  active?: boolean;
};

export const HeaderActions = ({ actions }: { actions: readonly HeaderAction[] }) =>
  actions.map(({ id, ...action }) => <IconButton key={id} {...action} testID={`header-${id}`} />);
