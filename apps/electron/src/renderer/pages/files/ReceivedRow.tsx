import type { ReceivedFile } from "../../../shared/contracts/tailnet";
import { RecordRow } from "../../components/RecordRow";
import { TintMark } from "../../components/TintMark";
import type { ReceivedFiles } from "../../features/files/hooks/use-received-files";
import { useReceivedRowActions } from "../../features/files/hooks/use-row-actions";
import { fileMark, receivedMeta } from "../../features/files/model";
import styles from "./FilesPage.module.css";

export interface ReceivedRowProps {
  file: ReceivedFile;
  received: ReceivedFiles;
}

export function ReceivedRow({ file, received }: ReceivedRowProps) {
  return (
    <RecordRow
      title={file.name}
      leading={<TintMark {...fileMark(file.name)} />}
      className={styles.fileRow}
      meta={receivedMeta(file)}
      actions={useReceivedRowActions(file, received)}
    />
  );
}
