import Button from "@/components/ui/button";
import Header, { type HeaderAction } from "@/components/ui/header";
import MachineSwitcher, { MachineSheet } from "@/components/ui/machine-switcher";
import Menu from "@/components/ui/menu";
import Sheet from "@/components/ui/sheet";
import TextField from "@/components/ui/text-field";
import { NearbyComputers } from "@/features/account-devices";

import { useMachineSwitcher } from "../../hooks/use-machine-switcher";
import { MACHINE_COPY } from "../../utils/content";

export type MachineHeaderProps = { actions?: readonly HeaderAction[]; testID?: string };

/** Header of every tab: the machine switcher on the left, at most two actions on the right. */
const MachineHeader = ({ actions, testID }: MachineHeaderProps) => {
  const machine = useMachineSwitcher();
  return (
    <>
      <Header actions={actions} testID={testID}>
        <MachineSwitcher
          name={machine.name}
          tone={machine.tone}
          live={machine.connecting}
          statusLabel={machine.statusLabel}
          badge={machine.badge}
          onPress={machine.openSheet}
        />
      </Header>
      <MachineSheet {...machine.sheet}>
        <NearbyComputers onConnected={machine.sheet.onSelect} />
      </MachineSheet>
      <Menu {...machine.menu} testID="machine-menu" />
      <Sheet
        visible={machine.rename.visible}
        onClose={machine.rename.close}
        title={MACHINE_COPY.renameTitle}
        avoidKeyboard
        testID="machine-rename"
        footer={<Button label={MACHINE_COPY.save} size="lg" stretch onPress={machine.rename.save} testID="machine-rename-save" />}
      >
        <TextField
          label={MACHINE_COPY.renameLabel}
          value={machine.rename.name}
          onChangeText={machine.rename.setName}
          error={machine.rename.error ?? undefined}
          hint={machine.rename.hint}
          autoFocus
          selectTextOnFocus
          returnKeyType="done"
          onSubmitEditing={machine.rename.save}
          testID="machine-rename-name"
        />
      </Sheet>
    </>
  );
};

export default MachineHeader;
