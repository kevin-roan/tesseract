import type { CreateProvider } from "@tesseract/protocol";
import { useCallback, useState } from "react";
import { describeError } from "../../../app/connection";
import { useProviderActions, useProviders } from "../../../features/providers";
import { usePreferencesToast } from "../shared/use-preferences-toast";
import { useSandboxLink } from "../shared/use-sandbox-link";
import type { ProviderEditor } from "./editor/types";
import { PROVIDERS_LABELS } from "./labels";
import { selectedProvider } from "./model";
import { useProviderDrafts } from "./use-provider-drafts";

export function useProvidersPage() {
  const saved = useProviders();
  const link = useSandboxLink();
  const toast = usePreferencesToast();
  const onError = useCallback((error: unknown) => toast(PROVIDERS_LABELS.saveFailed(describeError(error)), true), [toast]);
  const actions = useProviderActions(saved.settings, onError);
  const drafts = useProviderDrafts();
  const [selectedId, select] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const { settings } = actions;
  const provider = settings ? selectedProvider(settings, selectedId) : undefined;
  const { edit, settle, forget } = drafts;

  const editorOf = (id: string): ProviderEditor => {
    const draft = drafts.draftOf(id);
    return {
      draft,
      saving: actions.isSaving(id),
      refreshing: actions.refreshing,
      edit: (patch) => edit(id, patch),
      revert: (...fields) => settle(id, draft, fields),
      save: async (body, ...fields) => {
        if (await actions.update(id, body)) settle(id, draft, fields);
      },
      refresh: () => void actions.refresh(id),
      remove: async () => {
        if (await actions.remove(id)) forget(id);
      },
    };
  };

  const create = async (body: CreateProvider & { id: string }) => {
    await actions.create(body);
    select(body.id);
  };

  return {
    ...link,
    settings,
    loading: saved.isLoading,
    unsupported: saved.unsupported,
    error: saved.error,
    retry: saved.retry,
    actions,
    provider,
    editor: provider ? editorOf(provider.id) : null,
    select,
    adding,
    setAdding,
    create,
  };
}
