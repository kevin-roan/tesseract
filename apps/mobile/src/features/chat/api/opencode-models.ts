import type { TesseractClient } from "@tesseract/client";
import type { OpencodeModelList } from "@tesseract/protocol";

export function fetchOpencodeModels(client: TesseractClient, signal: AbortSignal): Promise<OpencodeModelList> {
  return client.opencodeModels({ signal });
}
