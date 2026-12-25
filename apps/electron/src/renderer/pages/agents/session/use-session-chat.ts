import type { AgentRun, AgentRunMode, ClaudeSession, Provider } from "@tesseract/protocol";
import { useIsPresent } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { describeError } from "../../../app/connection";
import { copyText } from "../../../components/CopyButton";
import { showToast } from "../../../components/Toast";
import { DEFAULT_EFFORT_KEY, DEFAULT_MODEL_KEY } from "../../../features/agents/constants";
import { useAgentProviders } from "../../../features/agents/hooks/use-agent-providers";
import { useAgentProjects, useAgentRuns } from "../../../features/agents/hooks/use-agent-runs";
import { useAgentAttachments } from "../../../features/agents/hooks/use-attachments";
import { useStartInChatWindow } from "../../../features/agents/hooks/use-chat-window";
import { useSessionMessages } from "../../../features/agents/hooks/use-session-messages";
import { useStartRun } from "../../../features/agents/hooks/use-start-run";
import { CONVERSATION_LABELS } from "../../../features/agents/labels";
import { DEFAULT_MODE, projectName, runTitle } from "../../../features/agents/model";
import { followUpBlock, keptEffort, runProvider, startChoice } from "../../../features/agents/providers";
import { isClearCommand, newWindowPrompt } from "../../../features/agents/slash-commands";
import { useAgentsUi } from "../../../features/agents/store";
import { useBrainDraft } from "../../../features/brain/hooks/use-brain-draft";
import type { BrainChat } from "../../../features/brain/types";
import { buildNotices } from "../conversation/model";
import { useAccountCarry } from "../conversation/use-account-carry";

const SESSION_RUN: Pick<AgentRun, "agent" | "providerId"> = { agent: "claude", providerId: null };

/** A Claude Code chat no run here belongs to yet: its messages, and a composer whose first reply continues it as a run. */
export function useSessionChat(session: ClaudeSession) {
  const { sessionId, projectId, claudeAccountId } = session;
  const history = useSessionMessages(sessionId, session.active);
  const { names } = useAgentProjects();
  const { runs } = useAgentRuns();
  const select = useAgentsUi((state) => state.select);
  const openNew = useAgentsUi((state) => state.openNew);
  const runner = useStartRun();
  const startInWindow = useStartInChatWindow();
  const attachments = useAgentAttachments();
  const brain = useBrainDraft(projectId);
  const brainChat = useMemo<BrainChat>(() => ({ source: { sessionId }, runIds: [], sessionIds: [sessionId], projectId, used: [] }), [sessionId, projectId]);
  const carry = useAccountCarry({ agent: "claude", sessionId, projectId, claudeAccountId }, false);
  const { settings, known, manage } = useAgentProviders();
  const provider = useMemo(() => runProvider(settings, SESSION_RUN), [settings]);
  const blocked = useMemo(() => (known ? followUpBlock(settings, SESSION_RUN) : null), [known, settings]);

  const [draft, setDraft] = useState("");
  const [needsMe, setNeedsMe] = useState(false);
  const [model, setModel] = useState(DEFAULT_MODEL_KEY);
  const [effort, setEffort] = useState(DEFAULT_EFFORT_KEY);
  const [mode, setMode] = useState<AgentRunMode>(DEFAULT_MODE);

  /** Once the chat has a run, also one started on another device, it opens as a normal conversation. */
  const continuedAs = runs?.find((run) => run.sessionId === sessionId)?.id ?? null;
  const present = useIsPresent();
  useEffect(() => {
    if (present && continuedAs) select(continuedAs);
  }, [present, continuedAs, select]);

  const changeModel = (next: Provider, id: string) => {
    setModel(id);
    setEffort(keptEffort(next, id, effort));
  };
  const clear = () => openNew({ prompt: "", projectId: projectId ?? "" });

  const submit = (text: string) => {
    if (blocked || runner.busy) return;
    if (isClearCommand(text) && !attachments.hasItems) {
      clear();
      return;
    }
    const choice = startChoice({ providerId: provider.id, agent: provider.agent, model, effort });
    const windowPrompt = newWindowPrompt(text);
    const input = { prompt: attachments.prompt(windowPrompt ?? text), projectId, attachmentIds: attachments.uploadIds, brainContextIds: brain.ids, needsMe, ...choice };
    const settle = (started: unknown) => {
      if (!started) return;
      setDraft("");
      setNeedsMe(false);
      attachments.clear();
      brain.clear();
    };
    if (windowPrompt !== null) {
      void startInWindow(input).then(settle);
      return;
    }
    carry.guard(() => void runner.start({ ...input, mode, resumeSessionId: sessionId }).then(settle));
  };

  return {
    title: runTitle(session.title ?? ""),
    project: projectName(projectId, names),
    history: { ...history, error: history.error ? describeError(history.error) : null },
    copySession: () => void copyText(sessionId).then(() => showToast(CONVERSATION_LABELS.copied)),
    notices: buildNotices(
      { link: "live", error: runner.error, syncReport: null, blocked: blocked?.message },
      { dismissError: runner.clearError, dismissSync: () => undefined, ...(manage ? { manageProviders: manage } : {}) },
    ),
    carry,
    composer: {
      value: draft,
      onChange: setDraft,
      onSubmit: submit,
      busy: runner.busy,
      locked: blocked?.short ?? null,
      attachments,
      brain,
      needsMe: { active: needsMe, onToggle: () => setNeedsMe((current) => !current) },
      brainChat,
      provider,
      manageProviders: manage,
      model,
      onModelChange: changeModel,
      effort,
      onEffortChange: setEffort,
      mode,
      onModeChange: setMode,
      onClear: clear,
      canClear: !runner.busy,
      projectId,
    },
  };
}
