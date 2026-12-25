import { HANDOFF_PROMPT, handoffProviders, type AgentRun, type AgentRunMode, type Provider, type ProviderSettings } from "@tesseract/protocol";
import { useCallback, useMemo, useState } from "react";
import { describeError } from "../../../app/connection";
import { useApiClient, useApiQuery } from "../../../app/data";
import { AGENTS_QUERY_KEYS } from "../../../features/agents/constants";
import { HANDOFF_LABELS as L } from "../../../features/agents/labels";
import { keptEffort, pickModel, resolveChoice, startChoice, type AgentChoice } from "../../../features/agents/providers";

/** What the message box holds besides its text; it goes along with the copy. */
export interface HandoffDraft {
  text: string;
  /** Adds what the attachments contribute, such as a recording's transcript. */
  prompt(text: string): string;
  attachmentIds: readonly string[];
  brainContextIds: readonly string[];
  /** An attachment is still being uploaded. */
  blocked: boolean;
}

export interface HandoffOptions {
  run: AgentRun | null;
  settings: ProviderSettings;
  mode: AgentRunMode;
  autoTitle: boolean;
  draft: HandoffDraft;
  onStarted(run: AgentRun): void;
}

/** Copies the chat on screen into a new one with another provider. The original is only read. */
export function useHandoff({ run, settings, mode, autoTitle, draft, onStarted }: HandoffOptions) {
  const client = useApiClient();
  const ready = useMemo(() => (run ? handoffProviders(settings, run) : []), [run, settings]);
  const projectId = run?.projectId ?? null;
  const projects = useApiQuery(AGENTS_QUERY_KEYS.projects, (api, signal) => api.listProjects({ signal }), { enabled: projectId !== null && ready.length > 0 });
  /** Until the project is known, its chat is treated as confidential. */
  const confidential = projectId !== null && (!projects.data || projects.data.some(({ id, confidential }) => id === projectId && confidential));
  const providers = useMemo(() => (confidential ? ready.filter(({ agent }) => agent === "claude") : ready), [ready, confidential]);

  const [form, setForm] = useState<{ runId: string; message: string; picked: AgentChoice | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shown = form && form.runId === run?.id && providers.length > 0 ? form : null;
  const choice = useMemo(() => resolveChoice({ ...settings, providers }, shown?.picked ?? null), [settings, providers, shown?.picked]);
  const provider = providers.find(({ id }) => id === choice?.providerId) ?? null;

  const open = () => {
    if (!run || providers.length === 0) return;
    setError(null);
    setForm({ runId: run.id, message: draft.text.trim() ? draft.text : HANDOFF_PROMPT, picked: null });
  };
  const close = useCallback(() => {
    if (!busy) setForm(null);
  }, [busy]);
  const pick = useCallback((next: Provider, model: string) => setForm((current) => current && { ...current, picked: pickModel(next, model, choice?.effort ?? "") }), [choice?.effort]);
  const pickProvider = useCallback(
    (id: string) => setForm((current) => current && { ...current, picked: resolveChoice({ providers, defaultSelection: { providerId: id, model: null, effort: null } }, null) }),
    [providers],
  );
  const setEffort = useCallback(
    (effort: string) => {
      if (choice && provider) setForm((current) => current && { ...current, picked: { ...choice, effort: keptEffort(provider, choice.model, effort) } });
    },
    [choice, provider],
  );

  const canSubmit = Boolean(shown?.message.trim() && choice && provider) && !draft.blocked && !busy;
  const submit = () => {
    if (!client || !run || !shown || !choice || !provider || !canSubmit) return;
    setBusy(true);
    setError(null);
    client
      .startAgentRun({
        prompt: draft.prompt(shown.message.trim()),
        projectId: run.projectId ?? undefined,
        handoff: { runId: run.id },
        ...startChoice(choice),
        mode,
        ...(autoTitle ? { autoTitle: true } : {}),
        ...(draft.attachmentIds.length > 0 ? { attachmentIds: [...draft.attachmentIds] } : {}),
        ...(draft.brainContextIds.length > 0 ? { brainContextIds: [...draft.brainContextIds] } : {}),
      })
      .then(
        (started) => {
          setForm(null);
          onStarted(started);
        },
        (failure: unknown) => setError(L.failed(describeError(failure))),
      )
      .finally(() => setBusy(false));
  };

  return {
    /** Null while the chat cannot go to another provider. */
    open: providers.length > 0 ? open : null,
    dialog: {
      open: shown !== null,
      providers,
      provider,
      choice,
      message: shown?.message ?? "",
      setMessage: (message: string) => setForm((current) => current && { ...current, message }),
      pick,
      pickProvider,
      setEffort,
      stopsResume: Boolean(run?.autoResumeAt),
      canSubmit,
      busy,
      error,
      submit,
      close,
    },
  };
}

export type HandoffDialogModel = ReturnType<typeof useHandoff>["dialog"];
