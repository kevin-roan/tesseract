import { useCallback, useMemo } from "react";
import type { Icon } from "phosphor-react-native";
import type { SyncFileChange } from "@tesseract/protocol";

import Button from "@/components/ui/button";
import Notice from "@/components/ui/notice";
import Sheet from "@/components/ui/sheet";
import Text from "@/components/ui/text";
import { FlatList } from "react-native";
import ListSection from "@/components/ui/list-section";
import { SwitchRow } from "@/components/ui/row";
import { useAppTheme } from "@/hooks/use-app-theme";

import type { SyncSheetView } from "../../utils/sync";
import SyncFileRow from "../sync-file-row";
import createStyles from "./styles";

export type SyncConfirmSheetProps = {
  visible: boolean;
  view: SyncSheetView & { icon: Icon };
  selected?: ReadonlySet<string>;
  onToggleFile?: (path: string) => void;
  force: boolean;
  onForceChange: (force: boolean) => void;
  onConfirm: () => void;
  onClose: () => void;
  submitting: boolean;
  disabled?: boolean;
  error: string | null;
};

const keyOf = (change: SyncFileChange) => change.path;

const SyncConfirmSheet = ({
  visible,
  view,
  selected,
  onToggleFile,
  force,
  onForceChange,
  onConfirm,
  onClose,
  submitting,
  disabled = false,
  error,
}: SyncConfirmSheetProps) => {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const renderFile = useCallback(
    ({ item: change }: { item: SyncFileChange }) => (
      <SyncFileRow
        change={change}
        selected={view.selectable ? (selected?.has(change.path) ?? false) : undefined}
        onPress={view.selectable && onToggleFile ? () => onToggleFile(change.path) : undefined}
      />
    ),
    [view.selectable, selected, onToggleFile],
  );

  return (
    <Sheet visible={visible} onClose={onClose} title={view.title} scroll={false} testID="sync-confirm-sheet">
      <Text variant="bodySmall" color="textSecondary" style={styles.message}>
        {view.message}
      </Text>
      {view.files.length > 0 ? (
        <FlatList data={view.files} keyExtractor={keyOf} renderItem={renderFile} nestedScrollEnabled style={styles.files} />
      ) : null}
      {view.force ? (
        <ListSection footnote={view.force.footnote}>
          <SwitchRow title={view.force.label} value={force} onValueChange={onForceChange} />
        </ListSection>
      ) : null}
      {error ? <Notice tone="danger" message={error} /> : null}
      <Button
        label={view.confirmLabel}
        icon={view.icon}
        variant={view.destructive ? "danger" : "primary"}
        onPress={onConfirm}
        loading={submitting}
        disabled={disabled}
        stretch
      />
    </Sheet>
  );
};

export default SyncConfirmSheet;
