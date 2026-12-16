import { useMemo } from "react";
import type { Icon } from "phosphor-react-native";

import Menu from "@/components/ui/menu";

export type OptionMenuItem = { id: string; label: string; description?: string; icon?: Icon; disabled?: boolean; tone?: string };

export type OptionMenuProps = {
  visible: boolean;
  title: string;
  options: readonly OptionMenuItem[];
  selectedId?: string | null;
  onSelect: (id: string) => void;
  onClose: () => void;
  onDismissed?: () => void;
  testID?: string;
};

const OptionMenu = ({ options, selectedId, ...menu }: OptionMenuProps) => {
  const items = useMemo(
    () =>
      options.map(({ description, tone, ...option }) => ({
        ...option,
        detail: description,
        destructive: tone === "danger",
        selected: selectedId === undefined ? undefined : option.id === selectedId,
      })),
    [options, selectedId],
  );
  return <Menu {...menu} items={items} />;
};

export default OptionMenu;
