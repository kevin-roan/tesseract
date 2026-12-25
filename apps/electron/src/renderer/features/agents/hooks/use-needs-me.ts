import type { AgentRun } from "@tesseract/protocol";
import { useCallback, useEffect, useMemo, useState } from "react";
import { describeError } from "../../../app/connection";
import { useApiClient } from "../../../app/data";
import type { NeedsMeToggle } from "../../../components/NeedsMe";
import { showToast } from "../../../components/Toast";
import { formatLabel, MANAGE_LABELS } from "../labels";
import { useRunsCache } from "./use-runs-cache";

export interface NeedsMe {
  /** Null when the computer cannot mark chats. */
  toggle: NeedsMeToggle | null;
  /** The mark a chat that is not started yet begins with. */
  draft: boolean;
}

/**
 * The open chat's "needs me" mark, saved as soon as it is toggled. With `fresh`, the next message starts another chat,
 * so the mark waits for that message instead.
 */
export function useNeedsMe(run: AgentRun | null, fresh: boolean, onMarked?: (run: AgentRun) => void): NeedsMe {
  const client = useApiClient();
  const cache = useRunsCache();
  const [draft, setDraft] = useState(false);
  const [saving, setSaving] = useState(false);
  const runId = run?.id ?? null;
  const saved = run?.needsMe;
  useEffect(() => setDraft(false), [runId, fresh]);

  const save = useCallback(() => {
    if (!client || !runId) return;
    setSaving(true);
    client
      .markAgentRun(runId, { needsMe: !saved })
      .then(
        (marked) => {
          cache.upsert(marked);
          onMarked?.(marked);
        },
        (error: unknown) => showToast(formatLabel(MANAGE_LABELS.failed, { error: describeError(error) }), { tone: "danger" }),
      )
      .finally(() => setSaving(false));
  }, [client, cache, runId, saved, onMarked]);

  const toggle = useMemo<NeedsMeToggle | null>(() => {
    if (saved === undefined) return null;
    if (fresh) return { active: draft, onToggle: () => setDraft((current) => !current) };
    return { active: saved, disabled: saving, onToggle: save };
  }, [saved, fresh, draft, saving, save]);
  return { toggle, draft: fresh && draft };
}
