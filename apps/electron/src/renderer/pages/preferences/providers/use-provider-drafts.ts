import { useCallback, useState } from "react";
import type { ProviderDraft } from "./model";

const NO_DRAFT: ProviderDraft = {};

/** Unsaved text by provider: kept while another provider is open and when the saved settings change. */
export function useProviderDrafts() {
  const [drafts, setDrafts] = useState<Readonly<Record<string, ProviderDraft>>>({});

  const draftOf = (id: string): ProviderDraft => drafts[id] ?? NO_DRAFT;

  const edit = useCallback((id: string, patch: ProviderDraft) => setDrafts((current) => ({ ...current, [id]: { ...current[id], ...patch } })), []);

  /** Drops the fields that still hold what was `sent`; newer typing stays. */
  const settle = useCallback((id: string, sent: ProviderDraft, fields: readonly (keyof ProviderDraft)[]) => {
    setDrafts((current) => {
      const next = { ...current[id] };
      for (const field of fields) if (next[field] === sent[field]) delete next[field];
      return { ...current, [id]: next };
    });
  }, []);

  const forget = useCallback((id: string) => setDrafts((current) => Object.fromEntries(Object.entries(current).filter(([key]) => key !== id))), []);

  return { draftOf, edit, settle, forget };
}
