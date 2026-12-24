import type { Provider, UpdateProvider } from "@tesseract/protocol";
import type { ProviderDraft } from "../model";

export interface ProviderEditor {
  draft: ProviderDraft;
  saving: boolean;
  refreshing: boolean;
  edit(patch: ProviderDraft): void;
  revert(...fields: (keyof ProviderDraft)[]): void;
  /** Sends the change, then drops the drafts it came from. */
  save(body: UpdateProvider, ...fields: (keyof ProviderDraft)[]): Promise<void>;
  refresh(): void;
  remove(): Promise<void>;
}

export interface ProviderGroupProps {
  provider: Provider;
  editor: ProviderEditor;
}
