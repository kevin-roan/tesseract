import { useCallback, useState } from "react";
import type { Icon } from "phosphor-react-native";

import Row from "@/components/ui/row";

import OptionMenu, { type OptionMenuItem } from "../option-menu";

export type PickerRowProps = {
  label: string;
  icon?: Icon;
  options: readonly OptionMenuItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  testID?: string;
};

const PickerRow = ({ label, icon, options, selectedId, onSelect, testID }: PickerRowProps) => {
  const [open, setOpen] = useState(false);
  const show = useCallback(() => setOpen(true), []);
  const hide = useCallback(() => setOpen(false), []);
  return (
    <>
      <Row title={label} icon={icon} value={options.find(({ id }) => id === selectedId)?.label} chevron onPress={show} testID={testID} />
      <OptionMenu
        visible={open}
        title={label}
        options={options}
        selectedId={selectedId}
        onSelect={onSelect}
        onClose={hide}
        testID={testID ? `${testID}-menu` : undefined}
      />
    </>
  );
};

export default PickerRow;
