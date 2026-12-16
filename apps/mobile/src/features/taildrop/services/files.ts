import * as DocumentPicker from "expo-document-picker";
import { Directory, File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";

import { taildropDelete, taildropReceive, taildropSend } from "@/features/tailnet";

import { RECEIVED_DIR } from "../utils/constants";
import { TAILDROP_COPY } from "../utils/content";

export type SavedFile = { name: string; uri: string; size: number };

/** Picks one document and sends it to a peer with Taildrop; null when the user cancels the picker. */
export async function pickAndSend(peerId: string, onPicked?: (name: string) => void): Promise<string | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: "*/*", multiple: false, copyToCacheDirectory: true });
  const asset = result.canceled ? null : result.assets?.[0];
  if (!asset) return null;
  onPicked?.(asset.name);
  await taildropSend(peerId, asset.uri, asset.name);
  return asset.name;
}

export async function shareUri(uri: string, name: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new Error(TAILDROP_COPY.sharingUnavailable);
  await Sharing.shareAsync(uri, { dialogTitle: name });
}

/** Moves a waiting file onto the phone, then offers it to other apps. */
export async function receiveAndShare(name: string): Promise<void> {
  const uri = await taildropReceive(name);
  await shareUri(uri, name);
}

export const deleteWaiting = (name: string): Promise<void> => taildropDelete(name);

/** Files received earlier, newest names last as the OS lists them. */
export function savedFiles(): SavedFile[] {
  try {
    const folder = new Directory(Paths.document, RECEIVED_DIR);
    if (!folder.exists) return [];
    return folder
      .list()
      .filter((entry): entry is File => entry instanceof File)
      .map((file) => ({ name: file.name, uri: file.uri, size: file.size ?? 0 }));
  } catch {
    return [];
  }
}

export function deleteSaved(file: SavedFile): void {
  const entry = new File(file.uri);
  if (entry.exists) entry.delete();
}
