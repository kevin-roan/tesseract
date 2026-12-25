import { CLAUDE_EFFORTS } from "@tesseract/protocol";
import { sampleProviderSettings } from "@tesseract/protocol/fixtures";
import { CpuIcon, GaugeIcon, SparkleIcon } from "phosphor-react-native";

import type { ChatComposerState } from "@/features/chat/hooks/use-chat-composer";
import { AGENT_SHEET } from "@/features/chat/utils/agents";
import { EFFORT_SHEET, effortOptions } from "@/features/chat/utils/efforts";
import { AGENT_MODEL_SHEET, modelOptions } from "@/features/chat/utils/models";
import { providerOptions } from "@/features/chat/utils/providers";
import { AGENT_MODE_OPTIONS, AGENT_MODE_SHEET } from "@/features/chat/utils/modes";
import { ATTACH_OPTIONS } from "@/features/attachments/utils/sources";

type Overrides = Partial<Omit<ChatComposerState, "voice" | "attachments" | "newProject">> & {
  newProject?: Partial<ChatComposerState["newProject"]>;
  voice?: Partial<ChatComposerState["voice"]>;
  attachments?: Partial<ChatComposerState["attachments"]>;
};

const claude = sampleProviderSettings.providers[0]!;

export function chatComposerState({ voice, attachments, newProject, ...overrides }: Overrides = {}): ChatComposerState {
  return {
    text: "",
    setText: jest.fn(),
    followProject: jest.fn(),
    projectId: null,
    slash: { items: [], select: jest.fn() },
    mode: {
      id: "bypassPermissions",
      label: "Auto",
      detail: "Full access",
      description: "Full access to edit files and run commands.",
      badge: "Default",
      icon: SparkleIcon,
      options: AGENT_MODE_OPTIONS,
      sheet: AGENT_MODE_SHEET,
      select: jest.fn(),
    },
    agent: {
      id: "claude",
      kind: "claude",
      label: "Claude",
      description: "Claude Code, with your Claude accounts.",
      icon: SparkleIcon,
      options: providerOptions(sampleProviderSettings),
      sheet: AGENT_SHEET,
      fixed: false,
      select: jest.fn(),
    },
    model: {
      id: "default",
      label: "Default",
      icon: CpuIcon,
      options: modelOptions(claude, claude.models),
      sheet: AGENT_MODEL_SHEET,
      value: null,
      select: jest.fn(),
    },
    effort: {
      id: "default",
      label: null,
      icon: GaugeIcon,
      iconColor: "textSecondary",
      options: effortOptions(CLAUDE_EFFORTS),
      sheet: EFFORT_SHEET,
      value: null,
      select: jest.fn(),
    },
    account: null,
    needsMe: null,
    project: null,
    attach: { options: ATTACH_OPTIONS, select: jest.fn(), enabled: true },
    clipboard: { canPaste: false, paste: jest.fn(), pasteImages: jest.fn(), onFocus: jest.fn(), onBlur: jest.fn() },
    newProject: {
      visible: false,
      name: "",
      setName: jest.fn(),
      error: null,
      hint: "",
      creating: false,
      create: jest.fn(),
      skip: jest.fn(),
      close: jest.fn(),
      ...newProject,
    },
    brain: { chat: null, used: [], picked: [], full: false, tooMany: false, toggle: jest.fn(), remove: jest.fn(), restore: jest.fn(), clear: jest.fn() },
    sheet: null,
    openSheet: jest.fn(),
    closeSheet: jest.fn(),
    onSheetDismissed: jest.fn(),
    pickSource: jest.fn(),
    drop: jest.fn(),
    attachments: {
      items: [],
      notice: null,
      pick: jest.fn(),
      add: jest.fn(),
      addUploaded: jest.fn(),
      remove: jest.fn(),
      retry: jest.fn(),
      clear: jest.fn(),
      dismissNotice: jest.fn(),
      uploadIds: [],
      isUploading: false,
      hasFailed: false,
      canAttach: true,
      ...attachments,
    },
    voice: {
      phase: "idle",
      active: false,
      levels: [],
      elapsedLabel: "0:00",
      transcript: null,
      error: null,
      start: jest.fn(),
      stop: jest.fn(),
      cancel: jest.fn(),
      retry: jest.fn(),
      discard: jest.fn(),
      clearError: jest.fn(),
      fallback: null,
      dismissFallback: jest.fn(),
      ...voice,
    },
    primary: "mic",
    canSend: false,
    locked: false,
    queueing: false,
    send: jest.fn(),
    sendQueued: jest.fn(),
    startVoice: jest.fn(),
    sending: false,
    error: null,
    dismissError: jest.fn(),
    problem: null,
    dismissProblem: null,
    manageProviders: jest.fn(),
    notice: null,
    dismissNotice: jest.fn(),
    ...overrides,
  };
}
