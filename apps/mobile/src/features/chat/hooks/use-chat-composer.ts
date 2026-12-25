import { useCallback, useMemo, useRef, useState } from "react";
import { isApiError } from "@tesseract/client";
import { LIMITS, projectIdFromName, type AgentKind, type AgentModel, type AgentRun, type AgentRunBrainContext, type AgentRunFork, type AgentRunMode } from "@tesseract/protocol";

import { useAttachments } from "@/features/attachments/hooks/use-attachments";
import { useClipboardImage } from "@/features/attachments/hooks/use-clipboard-image";
import type { AttachSource, DraftAttachment, PickedFile, PickerSource } from "@/features/attachments/types";
import { fileNameOf, mimeTypeForName, pastedImageName } from "@/features/attachments/utils/files";
import { defaultPromptFor } from "@/features/attachments/utils/files";
import { ATTACH_OPTIONS, CAPTURE_OPTION, isPickerSource } from "@/features/attachments/utils/sources";
import { useComposerBrain } from "@/features/brain/hooks/use-composer-brain";
import type { BrainChat } from "@/features/brain/utils/contexts";
import { useChatCarry } from "@/features/claude-account/hooks/use-chat-carry";
import { useComposerClaudeAccount } from "@/features/claude-account/hooks/use-composer-claude-account";
import { useFloatingHost } from "@/features/floating-chat/hooks/use-floating-host";
import { useDraftInjection } from "@/features/island/hooks/use-draft-injection";
import { useIslandStore } from "@/features/island/store/island-store";
import { mergeDraftText, splitSharedItems } from "@/features/island/utils/shared";
import { useCreateProject, useStartAgentRun } from "@/features/sandbox/hooks/use-sandbox-mutations";
import { useSandboxClient } from "@/features/sandbox/hooks/use-sandbox-client";
import { useSandboxRuntime } from "@/features/sandbox/hooks/use-sandbox-runtime";
import { describeError } from "@/features/sandbox/utils/errors";
import { projectLocationHint } from "@/features/sandbox/utils/new-project";
import { useVoiceInput } from "@/features/voice/hooks/use-voice-input";
import type { VoiceNote } from "@/features/voice/hooks/use-voice-message";
import { appendDictation } from "@/features/voice/utils/dictation";
import type { SharedItem } from "@/modules/tesseract-island";

import { AGENT_MODE_DETAILS, AGENT_MODE_OPTIONS, AGENT_MODE_SHEET, DEFAULT_AGENT_MODE, isAgentMode } from "../utils/modes";
import type { ComposerOption } from "../utils/options";
import { resolveProjectChoice, type ProjectChoice } from "../utils/project-choice";
import { freeProjectName, projectNameError } from "../utils/project-name";
import { useComposerAgent } from "./use-composer-agent";
import { useDismissibleProblem } from "./use-dismissible-problem";
import { useNeedsMe, type MarkedRun } from "./use-needs-me";
import { useSlashCommands } from "./use-slash-commands";

export type ComposerSheet = "agent" | "mode" | "model" | "effort" | "account" | "attach" | "brain" | "project" | "new-project";

type OutgoingMessage = { prompt: string; attachmentIds: string[]; brainContextIds: string[] };

/** The next message starts a copy of another chat; `sessionId` is that chat's session. */
export type ComposerFork = { from: AgentRunFork; sessionId: string };

type ChatComposerOptions = {
  defaultProjectId?: string | null;
  projectOptions?: ComposerOption[];
  resumeSessionId?: string | null;
  /** Takes the place of `resumeSessionId`. Keep it stable between renders. */
  fork?: ComposerFork | null;
  /** The Claude account the resumed or forked chat last ran on. */
  resumeAccountId?: string | null;
  defaultMode?: AgentRunMode | null;
  defaultAgent?: AgentKind | null;
  /** Provider the continued chat ran with; null is its agent's built-in one. */
  defaultProviderId?: string | null;
  defaultModel?: AgentModel | null;
  defaultEffort?: string | null;
  /** The chat stays with its provider; by default whenever a session is resumed or forked. */
  fixedAgent?: boolean;
  /** The open chat, for saving it to the brain; null for a new one. */
  brainChat?: BrainChat | null;
  /** The newest run of the open chat, which carries its "needs me" mark; null for a new one. */
  chatRun?: MarkedRun | null;
  /** A brain context picked from the start. */
  brainContextId?: string | null;
  /** The user can draft but not send, e.g. while the run being continued is still working. */
  locked?: boolean;
  /** A new chat with no project picked asks for one; off, it runs in the workspace root. */
  askForProject?: boolean;
  /** While locked, Send hands the message here to go out later instead of refusing it. */
  onQueue?: (prompt: string, attachmentIds: string[], attachments: DraftAttachment[], brainContexts: AgentRunBrainContext[]) => void;
  onStarted: (run: AgentRun) => void;
  /** `/clear` typed alone: the screen empties in place and the chat stays in the history. */
  onClear?: () => void;
};

export type ChatComposerState = ReturnType<typeof useChatComposer>;

export function useChatComposer({
  defaultProjectId = null,
  projectOptions,
  resumeSessionId = null,
  fork = null,
  resumeAccountId = null,
  defaultMode = null,
  defaultAgent = null,
  defaultProviderId = null,
  defaultModel = null,
  defaultEffort = null,
  fixedAgent = Boolean(fork ?? resumeSessionId),
  brainChat = null,
  chatRun = null,
  brainContextId = null,
  locked = false,
  askForProject = true,
  onQueue,
  onStarted,
  onClear,
}: ChatComposerOptions) {
  const chatSessionId = fork?.sessionId ?? resumeSessionId;
  const [text, setText] = useState("");
  const [chosenMode, setChosenMode] = useState<AgentRunMode | null>(null);
  const [projectChoice, setProjectChoice] = useState<ProjectChoice | undefined>(undefined);
  const [sheet, setSheet] = useState<ComposerSheet | null>(null);
  /** A new chat waiting for the user to name a project for it or go without one. */
  const [pendingChat, setPendingChat] = useState<OutgoingMessage | null>(null);
  const [projectName, setProjectName] = useState("");
  const [projectNameIssue, setProjectNameIssue] = useState<string | null>(null);
  const queuedSourceRef = useRef<PickerSource | "capture" | null>(null);
  /** The capture sheet lives in the app, so the floating window over other apps cannot offer it. */
  const capturable = useFloatingHost() !== "window";
  const openCapture = useIslandStore((state) => state.openCapture);
  /** Set synchronously so taps that land before the pending state re-renders cannot start a second run. */
  const inFlightRef = useRef(false);
  const attachments = useAttachments();
  const clipboard = useClipboardImage();
  const brain = useComposerBrain({ chat: brainChat, initialId: brainContextId });
  const { picked: pickedContexts, clear: clearContexts } = brain;
  const needsMe = useNeedsMe(chatRun);
  const { draft: startsMarked, clearDraft: clearMark } = needsMe;
  const { onHost } = useSandboxRuntime();
  const start = useStartAgentRun();
  const createProject = useCreateProject();
  const { mutateAsync } = start;
  const { mutateAsync: createProjectAsync } = createProject;
  const { reset: resetCreateProject } = createProject;
  const { clear: clearAttachments, add: addAttachments } = attachments;
  useDraftInjection({ setText, add: addAttachments });

  const mode = chosenMode ?? defaultMode ?? DEFAULT_AGENT_MODE;
  const sandboxId = useSandboxClient().sandbox?.id ?? null;
  const chosenProjectId = resolveProjectChoice(projectChoice, sandboxId, projectOptions);
  const projectId = chosenProjectId === undefined ? defaultProjectId : chosenProjectId;
  const choice = useComposerAgent({ defaultAgent, defaultProviderId, defaultModel, defaultEffort, fixed: fixedAgent });
  const { request } = choice;
  const { problem, dismissProblem } = useDismissibleProblem(choice.problem, choice.provider);
  const isClaude = choice.agent.kind === "claude";
  const slash = useSlashCommands({ text, setText, projectId, enabled: isClaude });
  const claudeAccount = useComposerClaudeAccount(projectId);
  const {
    ensure: ensureCarried,
    askAfterSwitch,
    copying,
  } = useChatCarry({
    sessionId: isClaude ? chatSessionId : null,
    from: resumeAccountId,
    to: claudeAccount.resolved ? claudeAccount.id : null,
    list: claudeAccount.list,
    waiting: claudeAccount.saving || locked,
  });

  /** A new chat with no project picked asks first; one where the user cleared the project runs in the workspace root. */
  const asksForProject = askForProject && projectId === null && chosenProjectId === undefined && !chatSessionId;

  const startRun = useCallback(
    async ({ prompt, attachmentIds, brainContextIds }: OutgoingMessage, targetProjectId: string | null, clearDraft = true) => {
      if (inFlightRef.current) return null;
      inFlightRef.current = true;
      let run: AgentRun;
      try {
        if (!(await ensureCarried())) return null;
        run = await mutateAsync({
          prompt,
          autoTitle: true,
          ...request,
          mode,
          ...(attachmentIds.length > 0 ? { attachmentIds: attachmentIds.slice(-LIMITS.maxRunAttachments) } : {}),
          ...(brainContextIds.length > 0 ? { brainContextIds } : {}),
          ...(startsMarked ? { needsMe: true } : {}),
          ...(targetProjectId ? { projectId: targetProjectId } : {}),
          ...(fork ? { fork: fork.from } : resumeSessionId ? { resumeSessionId } : {}),
        });
      } finally {
        inFlightRef.current = false;
      }
      if (clearDraft) {
        setText("");
        clearAttachments();
        clearContexts(brainContextIds);
        clearMark();
      }
      onStarted(run);
      return run;
    },
    [ensureCarried, mutateAsync, request, mode, fork, resumeSessionId, clearAttachments, clearContexts, startsMarked, clearMark, onStarted],
  );

  const existingProjectIds = useMemo(() => (projectOptions ?? []).map((option) => option.id), [projectOptions]);

  const submit = useCallback(
    async (message: OutgoingMessage) => {
      if (!asksForProject) return startRun(message, projectId);
      setPendingChat(message);
      setProjectName(freeProjectName(message.prompt, existingProjectIds));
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
    let createdName: string;
    try {
      ({
        project: { id: createdId, name: createdName },
      } = await createProjectAsync({ name }));
    } catch (cause) {
      resetCreateProject();
      setProjectNameIssue(
        isApiError(cause, "conflict") ? `${projectIdFromName(name) ?? name} already exists.` : describeError(cause),
      );
      return;
    }
    setProjectChoice({ id: createdId, label: createdName, sandboxId });
    setPendingChat(null);
    setSheet(null);
    await startRun(pendingChat, createdId).catch(() => undefined);
  }, [pendingChat, projectName, existingProjectIds, createProjectAsync, resetCreateProject, startRun, sandboxId]);

  const startWithoutProject = useCallback(() => {
    if (!pendingChat) return;
    setProjectChoice({ id: null, label: null, sandboxId });
    setPendingChat(null);
    setSheet(null);
    startRun(pendingChat, null).catch(() => undefined);
  }, [pendingChat, startRun, sandboxId]);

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
  const onDictated = useCallback((spoken: string) => setText((current) => appendDictation(current, spoken)), []);
  const voice = useVoiceInput({ onNote: onVoiceReady, onDictated });

  /** Locked with a queue still takes messages; only a lock without one blocks sending. */
  const queueing = locked && onQueue !== undefined;
  const blocked = locked && !queueing;
  const trimmed = text.trim();
  const hasDraft = trimmed.length > 0 || attachments.items.length > 0;
  const canSend =
    !blocked &&
    !problem?.blocks &&
    !choice.waiting &&
    hasDraft &&
    trimmed.length <= LIMITS.maxPromptLength &&
    !attachments.isUploading &&
    !attachments.hasFailed &&
    !brain.tooMany &&
    !start.isPending &&
    !createProject.isPending &&
    !copying &&
    !(chatSessionId && claudeAccount.saving) &&
    !voice.active;

  const send = useCallback(() => {
    if (onClear && trimmed.toLowerCase() === "/clear" && attachments.items.length === 0) {
      setText("");
      onClear();
      return;
    }
    if (!canSend) return;
    const prompt = trimmed || defaultPromptFor(attachments.items);
    const brainContextIds = pickedContexts.map(({ id }) => id);
    if (queueing && onQueue) {
      onQueue(prompt, attachments.uploadIds, attachments.items, pickedContexts.map(({ id, title }) => ({ id, title })));
      setText("");
      clearAttachments();
      clearContexts(brainContextIds);
      return;
    }
    submit({ prompt, attachmentIds: attachments.uploadIds, brainContextIds }).catch(() => undefined);
  }, [canSend, trimmed, attachments.items, attachments.uploadIds, queueing, onQueue, onClear, clearAttachments, pickedContexts, clearContexts, submit]);

  /** Sends what was queued while Claude worked, leaving whatever the user is drafting now in place. */
  const sendQueued = useCallback(
    (prompt: string, attachmentIds: string[], brainContextIds: string[] = []) => startRun({ prompt, attachmentIds, brainContextIds }, projectId, false),
    [startRun, projectId],
  );

  const { start: startRecording, clearError: clearVoiceError } = voice;
  const sending = start.isPending || createProject.isPending || copying;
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

  const effortChoice = choice.effort;
  const selectEffort = useCallback(
    (id: string) => {
      effortChoice?.select(id);
      setSheet(null);
    },
    [effortChoice],
  );

  const selectAccount = useCallback(
    (id: string) => {
      selectClaudeAccount(id);
      if (chatSessionId) askAfterSwitch(id);
      setSheet(null);
    },
    [selectClaudeAccount, askAfterSwitch, chatSessionId],
  );

  const chooseProject = useCallback(
    (id: string | null) =>
      setProjectChoice({ id, label: projectOptions?.find((option) => option.id === id)?.label ?? null, sandboxId }),
    [projectOptions, sandboxId],
  );
  const selectProject = useCallback(
    (id: string) => {
      chooseProject(projectId === id ? null : id);
      setSheet(null);
    },
    [chooseProject, projectId],
  );

  /** Follows a project picked elsewhere on the screen; anything that is not a project goes back to the default. */
  const followProject = useCallback(
    (id: string | null) => {
      if (id !== null && existingProjectIds.includes(id)) chooseProject(id);
      else setProjectChoice(undefined);
    },
    [chooseProject, existingProjectIds],
  );

  const selectAttachSource = useCallback((id: string) => {
    queuedSourceRef.current = isPickerSource(id) || id === "capture" ? id : null;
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
    if (source === "capture") openCapture();
    else if (source) pickSource(source);
  }, [pickSource, openCapture]);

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

  const insert = useCallback(
    (draft: { text: string | null; files: PickedFile[] }, source: AttachSource) => {
      if (draft.text) setText((current) => mergeDraftText(current, draft.text));
      if (draft.files.length > 0) addFiles(draft.files, source);
    },
    [addFiles],
  );
  const drop = useCallback(
    (items: readonly SharedItem[]) => {
      const { text: dropped, images, files } = splitSharedItems(items);
      insert({ text: dropped, files: [...images, ...files] }, "share");
    },
    [insert],
  );

  const pasteImage = useCallback(() => pickSource("clipboard"), [pickSource]);

  const attachOptions = useMemo(() => {
    const options = clipboard.present ? ATTACH_OPTIONS : ATTACH_OPTIONS.filter((option) => option.id !== "clipboard");
    return capturable ? [...options, CAPTURE_OPTION] : options;
  }, [clipboard.present, capturable]);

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
    (needsMe.error ? describeError(needsMe.error) : null) ??
    claudeAccount.error;
  const { reset: resetMark } = needsMe;
  const dismissError = useCallback(() => {
    clearVoiceError();
    dismissNotice();
    resetStart();
    resetCreateProject();
    dismissAccountError();
    resetMark();
  }, [resetMark, clearVoiceError, dismissNotice, resetStart, resetCreateProject, dismissAccountError]);

  return {
    text,
    setText,
    projectId,
    followProject,
    slash,
    mode: { id: mode, ...AGENT_MODE_DETAILS[mode], options: AGENT_MODE_OPTIONS, sheet: AGENT_MODE_SHEET, select: selectMode },
    agent: { ...choice.agent, select: selectAgent },
    model: { ...choice.model, select: selectModel },
    effort: effortChoice ? { ...effortChoice, select: selectEffort } : null,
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
    brain,
    /** Offered once something is typed, and as long as the chat is marked. */
    needsMe: needsMe.available && (trimmed.length > 0 || needsMe.active) ? { active: needsMe.active, saving: needsMe.saving, toggle: needsMe.toggle } : null,
    sheet,
    openSheet,
    closeSheet,
    onSheetDismissed,
    attachments,
    pickSource,
    /** Takes files, text and links dragged in from any app. */
    drop,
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
    /** What is wrong with the chosen provider, and whether it stops messages. */
    problem,
    dismissProblem,
    /** Opens the Providers settings; null where there is no screen to open. */
    manageProviders: choice.manage,
    notice: voice.phase === "idle" ? voice.fallback : null,
    dismissNotice: voice.dismissFallback,
  };
}
