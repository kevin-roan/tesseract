import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { DotsThreeIcon, PlusIcon } from "phosphor-react-native";

import { useThemeStyles } from "@/hooks/use-theme-styles";
import type { Tone } from "@/lib/tone";
import { IconSize, type Theme } from "@/theme";

import IconButton from "../icon-button";
import Row from "../row";
import Sheet from "../sheet";
import StatusDot from "../status-dot";

export type MachineItem = { id: string; name: string; detail?: string; tone: Tone; selected: boolean };

export type MachineSheetProps = {
  visible: boolean;
  machines: readonly MachineItem[];
  onSelect: (id: string) => void;
  onAdd: () => void;
  /** The … of a machine: rename and remove. */
  onMore: (id: string) => void;
  onClose: () => void;
  onDismissed?: () => void;
  title?: string;
  addLabel?: string;
  /** Between the machines and the add row; mounted only while the sheet is up. */
  children?: ReactNode;
  testID?: string;
};

const createStyles = ({ spacing }: Theme) =>
  StyleSheet.create({
    item: { flexDirection: "row", alignItems: "center", paddingRight: spacing.xs },
    row: { flex: 1 },
    leading: { width: IconSize.md, alignItems: "center" },
  });

const MachineSheet = ({
  visible,
  machines,
  onSelect,
  onAdd,
  onMore,
  onClose,
  onDismissed,
  title = "Computers",
  addLabel = "Add a computer",
  children,
  testID = "machine-sheet",
}: MachineSheetProps) => {
  const { styles } = useThemeStyles(createStyles);
  return (
    <Sheet visible={visible} onClose={onClose} onDismissed={onDismissed} title={title} flush testID={testID}>
      {machines.map((machine) => (
        <View key={machine.id} style={styles.item}>
          <View style={styles.row}>
            <Row
              title={machine.name}
              subtitle={machine.detail}
              leading={
                <View style={styles.leading}>
                  <StatusDot tone={machine.tone} />
                </View>
              }
              checked={machine.selected}
              onPress={() => onSelect(machine.id)}
              testID={`${testID}-${machine.id}`}
            />
          </View>
          <IconButton icon={DotsThreeIcon} label={`Options for ${machine.name}`} onPress={() => onMore(machine.id)} />
        </View>
      ))}
      {children}
      <Row title={addLabel} icon={PlusIcon} onPress={onAdd} testID={`${testID}-add`} />
    </Sheet>
  );
};

export default MachineSheet;
