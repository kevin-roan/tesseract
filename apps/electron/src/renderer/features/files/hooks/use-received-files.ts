import { useCallback, useEffect, useMemo } from "react";
import type { ReceivedFile } from "../../../../shared/contracts/tailnet";
import { describeError, usePoller, useWindowVisible } from "../../../app/connection";
import { ipc } from "../../../lib/ipc";
import { REFRESH_INTERVAL_MS } from "../constants";
import { filesStore, useFilesStore } from "../store";

export interface ReceivedFiles {
  files: ReceivedFile[] | null;
  refresh(): void;
  open(file: ReceivedFile): void;
  reveal(file: ReceivedFile): void;
}

export function useReceivedFiles(report: (message: string) => void): ReceivedFiles {
  const files = useFilesStore((state) => state.received);
  const enabled = useWindowVisible();
  const { refresh } = usePoller(() => ipc.tailnet.received(), REFRESH_INTERVAL_MS, {
    enabled,
    onResult: filesStore.setReceived,
    onError: (error) => report(describeError(error)),
  });

  useEffect(() => ipc.tailnet.on("state", refresh), [refresh]);

  const open = useCallback(
    (file: ReceivedFile) => {
      ipc.tailnet.openReceived(file.name).catch((error: unknown) => {
        report(describeError(error));
        refresh();
      });
    },
    [report, refresh],
  );
  const reveal = useCallback(
    (file: ReceivedFile) => {
      ipc.app.showItemInFolder(file.path).catch((error: unknown) => report(describeError(error)));
    },
    [report],
  );

  return useMemo(() => ({ files, refresh, open, reveal }), [files, refresh, open, reveal]);
}
