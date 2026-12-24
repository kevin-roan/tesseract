import { useComputerReceivedFiles } from "@/features/sandbox/hooks/use-sandbox-queries";

import { describeFileError } from "../utils/errors";
import { useReceivedFileDownload } from "./use-file-download";

/** Files in the computer's `Downloads/Tesseract` folder. */
export function useReceivedFiles() {
  const query = useComputerReceivedFiles();
  const downloads = useReceivedFileDownload();

  return {
    files: query.data ?? [],
    loading: query.isLoading,
    error: query.error ? describeFileError(query.error) : null,
    retry: () => void query.refetch(),
    download: downloads.download,
    share: downloads.share,
    localStatus: downloads.status,
    downloadError: downloads.error,
  };
}
