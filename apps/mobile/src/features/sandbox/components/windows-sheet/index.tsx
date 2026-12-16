import { AppWindowIcon, WarningIcon } from "phosphor-react-native";

import EmptyState from "@/components/ui/empty-state";
import ListSection from "@/components/ui/list-section";
import Notice from "@/components/ui/notice";
import Sheet from "@/components/ui/sheet";

import { useWindowsSheet } from "../../hooks/use-windows-sheet";
import { WINDOWS_COPY } from "../../utils/windows";
import DisplayWindowRow from "../display-window-row";

export type WindowsSheetProps = {
  visible: boolean;
  onClose: () => void;
};

const WindowsSheet = ({ visible, onClose }: WindowsSheetProps) => {
  const sheet = useWindowsSheet(visible, onClose);
  const { windows } = sheet;

  return (
    <Sheet visible={visible} onClose={onClose} title={WINDOWS_COPY.title} testID="windows-sheet">
      {sheet.error && !windows ? (
        <EmptyState
          compact
          icon={WarningIcon}
          title={WINDOWS_COPY.errorTitle}
          message={sheet.error}
          actionLabel="Try again"
          onAction={sheet.refresh}
        />
      ) : !windows ? (
        <EmptyState compact loading title={WINDOWS_COPY.loading} />
      ) : windows.length === 0 ? (
        <EmptyState
          compact
          icon={AppWindowIcon}
          loading={sheet.refreshing}
          title={WINDOWS_COPY.emptyTitle}
          message={WINDOWS_COPY.emptyMessage}
          actionLabel="Refresh"
          onAction={sheet.refresh}
        />
      ) : (
        <>
          {sheet.actionError ? (
            <Notice tone="danger" message={sheet.actionError} />
          ) : null}
          <ListSection footnote={WINDOWS_COPY.subtitle}>
            {windows.map((window) => (
              <DisplayWindowRow
                key={window.id}
                window={window}
                busy={sheet.busyId === window.id}
                onActivate={sheet.activate}
                onClose={sheet.close}
                onForceQuit={sheet.forceQuit}
              />
            ))}
          </ListSection>
        </>
      )}
    </Sheet>
  );
};

export default WindowsSheet;
