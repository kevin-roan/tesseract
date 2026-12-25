import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { effectiveSelection, HANDOFF_PROMPT, handoffProviders, LIMITS, type AgentRun, type Provider } from "@tesseract/protocol";

import { BRAIN_PICKER_COPY } from "@/features/brain/utils/content";
import { confidentialProjectIds } from "@/features/brain/utils/contexts";
import { useProviders } from "@/features/providers/hooks/use-providers";
import { useStartAgentRun } from "@/features/sandbox/hooks/use-sandbox-mutations";
import { useProjects } from "@/features/sandbox/hooks/use-sandbox-queries";
import { describeError } from "@/features/sandbox/utils/errors";

import { AGENT_DETAILS } from "../utils/agents";
import { HANDOFF_COPY } from "../utils/content";
import type { ChatComposerState } from "./use-chat-composer";
import { useRunChoice } from "./use-run-choice";

const NO_PROVIDERS: Provider[] = [];

type ChatHandoffOptions = {
  run: AgentRun | undefined;
  /** Off while the screen shows something else than the chat, e.g. a drafted fork. */
  enabled: boolean;
  composer: Pick<ChatComposerState, "text" | "setText" | "mode" | "attachments" | "brain">;
  onStarted: (run: AgentRun) => void;
};

export type ChatHandoffState = ReturnType<typeof useChatHandoff>;

/** Continues a copy of the open chat with another provider. The chat itself is never touched. */
export function useChatHandoff({ run, enabled, composer, onStarted }: ChatHandoffOptions) {
  const { settings } = useProviders();
  const projects = useProjects();
  const start = useStartAgentRun();
  const [visible, setVisible] = useState(false);
  const [message, setMessage] = useState(HANDOFF_PROMPT);
  /** The composer held a draft, which goes out with its attachments and contexts. */
  const [fromDraft, setFromDraft] = useState(false);
  /** Held from the tap until the sheet is opened again, so a tap while it slides away starts nothing. */
  const inFlight = useRef(false);

  const projectId = run?.projectId ?? null;
  const providers = useMemo(() => {
    if (!run || !enabled) return NO_PROVIDERS;
    const offered = handoffProviders(settings, run);
    const confidential = projectId !== null && confidentialProjectIds(projects.data).has(projectId);
    return confidential ? offered.filter(({ agent }) => agent === "claude") : offered;
  }, [run, enabled, settings, projectId, projects.data]);

  const selection = useMemo(() => (settings ? effectiveSelection(settings) : null), [settings]);
  const preferred = providers.find(({ id }) => id === selection?.providerId);
  const first = preferred ?? providers[0];
  const choice = useRunChoice(
    first
      ? { agent: first.agent, providerId: first.id, ...(preferred && selection?.model ? { model: selection.model } : {}), ...(preferred && selection?.effort ? { effort: selection.effort } : {}) }
      : null,
  );
  const target = providers.find(({ id }) => id === choice.agent.id) ?? null;
  const options = useMemo(() => providers.map(({ id, name, agent, accentColor }) => ({ id, label: name, icon: AGENT_DETAILS[agent].icon, accent: accentColor })), [providers]);

  const { text, setText, mode, attachments, brain } = composer;
  const { mutate, reset, isPending } = start;
  const { select } = choice.agent;
  const firstId = first?.id;
  const available = providers.length > 0;
  const hasTarget = target !== null;
  const hasDraft = text.trim().length > 0 || attachments.items.length > 0 || brain.picked.length > 0;
  const open = useCallback(() => {
    if (isPending) return;
    inFlight.current = false;
    reset();
    if (!hasTarget && firstId) select(firstId);
    setMessage(text.trim() || HANDOFF_PROMPT);
    setFromDraft(hasDraft);
    setVisible(true);
  }, [text, hasDraft, reset, isPending, hasTarget, firstId, select]);
  const close = useCallback(() => {
    if (!inFlight.current) setVisible(false);
  }, []);
  /** The chat went on by itself, e.g. after its limit reset. */
  useEffect(() => {
    if (!available && !isPending) setVisible(false);
  }, [available, isPending]);

  const prompt = message.trim();
  const tooLong = prompt.length > LIMITS.maxPromptLength;
  const draftIssue = attachments.hasFailed ? HANDOFF_COPY.uploadFailed : attachments.isUploading ? HANDOFF_COPY.uploading : brain.tooMany ? BRAIN_PICKER_COPY.tooMany : null;
  const blocked = fromDraft ? draftIssue : null;
  const canStart = target !== null && prompt.length > 0 && !tooLong && !blocked && !isPending;
  const { request } = choice;

  const submit = useCallback(() => {
    if (!run || !visible || !canStart || inFlight.current) return;
    inFlight.current = true;
    const attachmentIds = fromDraft ? attachments.uploadIds.slice(-LIMITS.maxRunAttachments) : [];
    const brainContextIds = fromDraft ? brain.picked.map(({ id }) => id) : [];
    mutate(
      {
        prompt,
        autoTitle: true,
        ...request,
        mode: mode.id,
        handoff: { runId: run.id },
        ...(run.projectId ? { projectId: run.projectId } : {}),
        ...(attachmentIds.length > 0 ? { attachmentIds } : {}),
        ...(brainContextIds.length > 0 ? { brainContextIds } : {}),
      },
      {
        onSuccess: (started) => {
          setVisible(false);
          if (fromDraft) {
            setText("");
            attachments.clear();
            brain.clear(brainContextIds);
          }
          onStarted(started);
        },
        onError: () => {
          inFlight.current = false;
        },
      },
    );
  }, [run, visible, canStart, fromDraft, attachments, brain, mutate, prompt, request, mode.id, setText, onStarted]);

  return {
    /** Another provider can take over. */
    available,
    visible: visible && run !== undefined,
    open,
    close,
    options,
    target,
    choice,
    message,
    setMessage,
    tooLong,
    /** Why the draft cannot go out yet. */
    blocked,
    attached: fromDraft ? attachments.items.length : 0,
    /** The original would go on by itself later; the copy takes its place. */
    stopsAutoResume: Boolean(run?.autoResumeAt),
    canStart,
    submit,
    starting: isPending,
    error: start.error ? describeError(start.error) : null,
  };
}
