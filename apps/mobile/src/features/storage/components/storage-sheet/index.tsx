import { BroomIcon, CheckCircleIcon, HardDrivesIcon, WarningIcon } from "phosphor-react-native";

import Button from "@/components/ui/button";
import EmptyState from "@/components/ui/empty-state";
import Notice from "@/components/ui/notice";
import Sheet from "@/components/ui/sheet";
import Text from "@/components/ui/text";
import ResourceItem from "@/features/sandbox/components/resource-item";
import { formatBytes } from "@/features/sandbox/utils/format";

import type { ProjectStorageState } from "../../hooks/use-project-storage";
import { storageRowSubtitle, STORAGE_COPY } from "../../utils/content";

export type StorageSheetProps = {
  state: ProjectStorageState;
};

const StorageSheet = ({ state }: StorageSheetProps) => (
  <Sheet visible={state.open} onClose={state.close} title={STORAGE_COPY.title} testID="storage-sheet">
    {state.subtitle ? (
      <Text variant="bodySmall" color="textSecondary">
        {state.subtitle}
      </Text>
    ) : null}
    {state.clearError ? <Notice tone="danger" icon={WarningIcon} message={state.clearError} /> : null}
    {state.clearedMessage ? <Notice tone="success" icon={CheckCircleIcon} message={state.clearedMessage} /> : null}
    {state.rows.length === 0 ? (
      state.error ? (
        <EmptyState
          compact
          icon={HardDrivesIcon}
          title={STORAGE_COPY.failedTitle}
          message={state.error}
          actionLabel={STORAGE_COPY.retry}
          onAction={state.retry}
        />
      ) : (
        <EmptyState compact loading title={STORAGE_COPY.loading} />
      )
    ) : (
      <>
        {state.rows.map((row) => (
          <ResourceItem
            key={row.id}
            icon={row.icon}
            title={row.label}
            subtitle={storageRowSubtitle(row)}
            meta={formatBytes(row.sizeBytes)}
            footer={
              row.clearable ? (
                <Button
                  label={STORAGE_COPY.clear}
                  icon={BroomIcon}
                  variant="secondary"
                  size="sm"
                  loading={state.clearingCategory === row.id}
                  disabled={state.clearingCategory !== null}
                  onPress={() => state.clear(row.id)}
                  accessibilityLabel={`${STORAGE_COPY.clear} ${row.label}`}
                />
              ) : undefined
            }
          />
        ))}
        {state.canClearAll ? (
          <Button
            label={STORAGE_COPY.clearAll}
            icon={BroomIcon}
            variant="danger"
            stretch
            loading={state.clearingCategory === "all"}
            disabled={state.clearingCategory !== null}
            onPress={state.clearAll}
          />
        ) : (
          <Notice message={STORAGE_COPY.nothingToClear} />
        )}
      </>
    )}
  </Sheet>
);

export default StorageSheet;
