import { useCallback, useMemo, useRef, useState } from "react";
import { isApiError } from "@tesseract/client";
import { LIMITS, projectIdFromName, type AgentKind, type AgentModel, type AgentRun, type AgentRunMode } from "@tesseract/protocol";

import { useAttachments } from "@/features/attachments/hooks/use-attachments";
import { useClipboardImage } from "@/features/attachments/hooks/use-clipboard-image";
import type { DraftAttachment, PickerSource } from "@/features/attachments/types";
import { fileNameOf, mimeTypeForName, pastedImageName } from "@/features/attachments/utils/files";
import { defaultPromptFor } from "@/features/attachments/utils/files";
import { ATTACH_OPTIONS, isPickerSource } from "@/features/attachments/utils/sources";
import { useComposerClaudeAccount } from "@/features/claude-account/hooks/use-composer-claude-account";
import { useDraftInjection } from "@/features/island/hooks/use-draft-injection";
import { mergeDraftText } from "@/features/island/utils/shared";
import { useCreateProject, useStartAgentRun } from "@/features/sandbox/hooks/use-sandbox-mutations";
import { useSandboxRuntime } from "@/features/sandbox/hooks/use-sandbox-runtime";
import { describeError } from "@/features/sandbox/utils/errors";
import { projectLocationHint } from "@/features/sandbox/utils/new-project";
import { useVoiceMessage, type VoiceNote } from "@/features/voice/hooks/use-voice-message";

import { AGENT_MODE_DETAILS, AGENT_MODE_OPTIONS, AGENT_MODE_SHEET, DEFAULT_AGENT_MODE, isAgentMode } from "../utils/modes";
import type { ComposerOption } from "../utils/options";
import { freeProjectName, projectNameError } from "../utils/project-name";
import { useComposerAgent } from "./use-composer-agent";
import { useSlashCommands } from "./use-slash-commands";

export type ComposerSheet = "agent" | "mode" | "model" | "account" | "attach" | "project" | "new-project";

/** A new chat waiting for the user to name a project for it or go without one. */
type PendingChat = { prompt: string; attachmentIds: string[] };

type ChatComposerOptions = {
  defaultProjectId?: string | null;
  projectOptions?: ComposerOption[];
  resumeSessionId?: string | null;
  defaultMode?: AgentRunMode | null;
  defaultAgent?: AgentKind | null;
  defaultModel?: AgentModel | null;
  /** The user can draft but not send, e.g. while the run being continued is still working. */
  locked?: boolean;
  /** While locked, Send hands the message here to go out later instead of refusing it. */
  onQueue?: (prompt: string, attachmentIds: string[], attachments: DraftAttachment[]) => void;
  onStarted: (run: AgentRun) => void;
  /** `/clear` typed alone: the screen empties in place and the chat stays in the history. */
  onClear?: () => void;
};

export type ChatComposerState = ReturnType<typeof useChatComposer>;

export function useChatComposer({
  defaultProjectId = null,
  projectOptions,
  resumeSessionId = null,
  defaultMode = null,
  defaultAgent = null,
  defaultModel = null,
  locked = false,
  onQueue,
  onStarted,
  onClear,
}: ChatComposerOptions) {
  const [text, setText] = useState("");
  const [chosenMode, setChosenMode] = useState<AgentRunMode | null>(null);
  const [chosenProjectId, setChosenProjectId] = useState<string | null | undefined>(undefined);
  const [sheet, setSheet] = useState<ComposerSheet | null>(null);
  const [pendingChat, setPendingChat] = useState<PendingChat | null>(null);
  const [projectName, setProjectName] = useState("");
  const [projectNameIssue, setProjectNameIssue] = useState<string | null>(null);
  const queuedSourceRef = useRef<PickerSource | null>(null);
  /** Set synchronously so taps that land before the pending state re-renders cannot start a second run. */
  const inFlightRef = useRef(false);
  const attachments = useAttachments();
  const clipboard = useClipboardImage();
  const { onHost } = useSandboxRuntime();
  const start = useStartAgentRun();
  const createProject = useCreateProject();
  const { mutateAsync } = start;
  const { mutateAsync: createProjectAsync } = createProject;
  const { reset: resetCreateProject } = createProject;
  const { clear: clearAttachments, add: addAttachments } = attachments;
  useDraftInjection({ setText, add: addAttachments });

  const mode = chosenMode ?? defaultMode ?? DEFAULT_AGENT_MODE;
  const projectId = chosenProjectId === undefined ? defaultProjectId : chosenProjectId;
  const choice = useComposerAgent({ defaultAgent, defaultModel, fixed: Boolean(resumeSessionId) });
  const agent = choice.agent.id;
  const model = choice.model.value;
  const isClaude = agent === "claude";
  const slash = useSlashCommands({ text, setText, projectId, enabled: isClaude });
  const claudeAccount = useComposerClaudeAccount(projectId);

  /** A new chat with no project picked asks first; one where the user cleared the project runs in the workspace root. */
  const asksForProject = projectId === null && chosenProjectId === undefined && !resumeSessionId;

  const startRun = useCallback(
    async (prompt: string, attachmentIds: string[], targetProjectId: string | null, clearDraft = true) => {
      if (inFlightRef.current) return null;
      inFlightRef.current = true;
      let run: AgentRun;
      try {
        run = await mutateAsync({
          prompt,
          agent,
          mode,
          ...(model ? { model } : {}),
          ...(attachmentIds.length > 0 ? { attachmentIds: attachmentIds.slice(-LIMITS.maxRunAttachments) } : {}),
          ...(targetProjectId ? { projectId: targetProjectId } : {}),
          ...(resumeSessionId ? { resumeSessionId } : {}),
        });
      } finally {
        inFlightRef.current = false;
      }
      if (clearDraft) {
        setText("");
        clearAttachments();
      }
      onStarted(run);
      return run;
    },
    [mutateAsync, agent, mode, model, resumeSessionId, clearAttachments, onStarted],
  );

  const existingProjectIds = useMemo(() => (projectOptions ?? []).map((option) => option.id), [projectOptions]);

  const submit = useCallback(
    async (prompt: string, attachmentIds: string[]) => {
      if (!asksForProject) return startRun(prompt, attachmentIds, projectId);
      setPendingChat({ prompt, attachmentIds });
      setProjectName(freeProjectName(prompt, existingProjectIds));
      setProjectNameIssue(null);
      setSheet("new-project");
      return null;
    },
    [asksForProject, startRun, projectId, existingProjectIds],
  );

  const changeProjectName = useCallback((name: string) => {
    setProjectName(name);
    setProjectNameIssue(null);
  }, []);

  const createAndStart = useCallback(async () => {
    if (!pendingChat || inFlightRef.current) return;
    const name = projectName.trim();
    const issue = projectNameError(name, existingProjectIds);
    if (issue) {
      setProjectNameIssue(issue);
      return;
    }
    let createdId: string;
    try {
      ({
        project: { id: createdId },
      } = await createProjectAsync({ name }));
    } catch (cause) {
      resetCreateProject();
      setProjectNameIssue(
        isApiError(cause, "conflict") ? `${projectIdFromName(name) ?? name} already exists.` : describeError(cause),
      );
      return;
    }
    setChosenProjectId(createdId);
    setPendingChat(null);
    setSheet(null);
    await startRun(pendingChat.prompt, pendingChat.attachmentIds, createdId).catch(() => undefined);
  }, [pendingChat, projectName, existingProjectIds, createProjectAsync, resetCreateProject, startRun]);

  const startWithoutProject = useCallback(() => {
    if (!pendingChat) return;
    setChosenProjectId(null);
    setPendingChat(null);
    setSheet(null);
    startRun(pendingChat.prompt, pendingChat.attachmentIds, null).catch(() => undefined);
  }, [pendingChat, startRun]);

  /** Backing out keeps the message in the empty input. */
  const closeNewProject = useCallback(() => {
    if (pendingChat) setText((current) => (current.trim() ? current : pendingChat.prompt));
    setPendingChat(null);
    setSheet(null);
  }, [pendingChat]);

  /** A voice note becomes a draft: the transcript lands in the input to edit, the audio in the tray, and the user sends. */
  const { addUploaded } = attachments;
  const onVoiceReady = useCallback(
    async ({ prompt, audio, uri }: VoiceNote) => {
      setText((current) => mergeDraftText(current, prompt));
      addUploaded(audio, uri);
    },
    [addUploaded],
  );
  const voice = useVoiceMessage({ onReady: onVoiceReady });

  /** Locked with a queue still takes messages; only a lock without one blocks sending. */
  const queueing = locked && onQueue !== undefined;
  const blocked = locked && !queueing;
  const trimmed = text.trim();
  const hasDraft = trimmed.length > 0 || attachments.items.length > 0;
  const canSend =
    !blocked &&
    hasDraft &&
    trimmed.length <= LIMITS.maxPromptLength &&
    !attachments.isUploading &&
    !attachments.hasFailed &&
    !start.isPending &&
    !createProject.isPending &&
    !voice.active;

  const send = useCallback(() => {
    if (onClear && trimmed.toLowerCase() === "/clear" && attachments.items.length === 0) {
      setText("");
      onClear();
      return;
    }
    if (!canSend) return;
    const prompt = trimmed || defaultPromptFor(attachments.items);
    if (queueing && onQueue) {
      onQueue(prompt, attachments.uploadIds, attachments.items);
      setText("");
      clearAttachments();
      return;
    }
    submit(prompt, attachments.uploadIds).catch(() => undefined);
  }, [canSend, trimmed, attachments.items, attachments.uploadIds, queueing, onQueue, onClear, clearAttachments, submit]);

  /** Sends what was queued while Claude worked, leaving whatever the user is drafting now in place. */
  const sendQueued = useCallback(
    (prompt: string, attachmentIds: string[]) => startRun(prompt, attachmentIds, projectId, false),
    [startRun, projectId],
  );

  const { start: startRecording, clearError: clearVoiceError } = voice;
  const sending = start.isPending || createProject.isPending;
  const startVoice = useCallback(() => {
    if (sending || blocked) return;
    clearVoiceError();
    void startRecording();
  }, [sending, blocked, clearVoiceError, startRecording]);

  const { refresh: refreshClipboard, consume: consumeClipboard } = clipboard;
  const { refresh: refreshAccounts, select: selectClaudeAccount } = claudeAccount;
  const openSheet = useCallback(
    (next: ComposerSheet) => {
      if (next === "attach") void refreshClipboard();
      if (next === "account") refreshAccounts();
      setSheet(next);
    },
    [refreshClipboard, refreshAccounts],
  );
  const closeSheet = useCallback(() => setSheet(null), []);

  const selectMode = useCallback((id: string) => {
    if (isAgentMode(id)) setChosenMode(id);
    setSheet(null);
  }, []);

  const { select: chooseAgent } = choice.agent;
  const selectAgent = useCallback(
    (id: string) => {
      chooseAgent(id);
      setSheet(null);
    },
    [chooseAgent],
  );

  const { select: chooseModel } = choice.model;
  const selectModel = useCallback(
    (id: string) => {
      chooseModel(id);
      setSheet(null);
    },
    [chooseModel],
  );

  const selectAccount = useCallback(
    (id: string) => {
      selectClaudeAccount(id);
      setSheet(null);
    },
    [selectClaudeAccount],
  );

  const selectProject = useCallback(
    (id: string) => {
      setChosenProjectId((current) => ((current === undefined ? defaultProjectId : current) === id ? null : id));
      setSheet(null);
    },
    [defaultProjectId],
  );

  const selectAttachSource = useCallback((id: string) => {
    queuedSourceRef.current = isPickerSource(id) ? id : null;
    setSheet(null);
  }, []);

  const { pick } = attachments;
  const pickSource = useCallback(
    (source: PickerSource) => {
      if (source === "clipboard") consumeClipboard();
      void pick(source);
    },
    [pick, consumeClipboard],
  );

  const onSheetDismissed = useCallback(() => {
    const source = queuedSourceRef.current;
    queuedSourceRef.current = null;
    if (source) pickSource(source);
  }, [pickSource]);

  const { add: addFiles } = attachments;
  const pasteImages = useCallback(
    (uris: string[]) => {
      addFiles(
        uris.map((uri) => {
          const name = fileNameOf(uri, pastedImageName());
          return { uri, name, mimeType: mimeTypeForName(name), sizeBytes: null };
        }),
        "clipboard",
      );
      consumeClipboard();
    },
    [addFiles, consumeClipboard],
  );

  const pasteImage = useCallback(() => pickSource("clipboard"), [pickSource]);

  const attachOptions = useMemo(
    () => (clipboard.present ? ATTACH_OPTIONS : ATTACH_OPTIONS.filter((option) => option.id !== "clipboard")),
    [clipboard.present],
  );

  const projectMenu = useMemo<ComposerOption[] | null>(
    () => (projectOptions && projectOptions.length > 0 ? projectOptions : null),
    [projectOptions],
  );
  const projectLabel = projectOptions?.find((option) => option.id === projectId)?.label ?? projectId;

  const { dismissNotice } = attachments;
  const { reset: resetStart } = start;
  const idleVoiceError = voice.phase === "idle" ? voice.error : null;
  const requestError = start.error ?? createProject.error;
  const { dismissError: dismissAccountError } = claudeAccount;
  const error =
    idleVoiceError ??
    attachments.notice ??
    (requestError && !voice.active ? describeError(requestError) : null) ??
    claudeAccount.error;
  const dismissError = useCallback(() => {
    clearVoiceError();
    dismissNotice();
    resetStart();
    resetCreateProject();
    dismissAccountError();
  }, [clearVoiceError, dismissNotice, resetStart, resetCreateProject, dismissAccountError]);

  return {
    text,
    setText,
    projectId,
    slash,
    mode: { id: mode, ...AGENT_MODE_DETAILS[mode], options: AGENT_MODE_OPTIONS, sheet: AGENT_MODE_SHEET, select: selectMode },
    agent: { ...choice.agent, select: selectAgent },
    model: { ...choice.model, select: selectModel },
    account: isClaude && claudeAccount.visible
      ? {
          id: claudeAccount.id,
          label: claudeAccount.label,
          saving: claudeAccount.saving,
          options: claudeAccount.options,
          sheet: claudeAccount.sheet,
          select: selectAccount,
        }
      : null,
    project: projectMenu ? { id: projectId, label: projectLabel, options: projectMenu, select: selectProject } : null,
    attach: { options: attachOptions, select: selectAttachSource, enabled: attachments.canAttach },
    clipboard: {
      canPaste: clipboard.hasImage && attachments.canAttach && !sending,
      paste: pasteImage,
      pasteImages,
      onFocus: clipboard.onFocus,
      onBlur: clipboard.onBlur,
    },
    newProject: {
      visible: sheet === "new-project",
      name: projectName,
      setName: changeProjectName,
      error: projectNameIssue,
      hint: onHost ? undefined : projectLocationHint(projectName),
      creating: createProject.isPending,
      create: createAndStart,
      skip: startWithoutProject,
      close: closeNewProject,
    },
    sheet,
    openSheet,
    closeSheet,
    onSheetDismissed,
    attachments,
    voice,
    primary: hasDraft ? ("send" as const) : ("mic" as const),
    canSend,
    locked: blocked,
    queueing,
    send,
    sendQueued,
    startVoice,
    sending,
    error,
    dismissError,
    notice: voice.phase === "idle" ? voice.fallback : null,
    dismissNotice: voice.dismissFallback,
  };
}
