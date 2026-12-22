import type { ConnectionState } from "@tesseract/client";
import type { AgentRun, BuildJob, BuildTarget, ProcessInfo, TerminalKind, VncAction } from "@tesseract/protocol";
import type { Icon } from "phosphor-react-native";

import type { Tone } from "@/lib/tone";
import type { BadgeProps } from "@/components/ui/badge";

export type PairedSandbox = {
  id: string;
  name: string;
  baseUrl: string;
  addedAt: string;
  /** `runtime:sandboxId` of the controller; entries paired by older versions lack it. */
  machineKey?: string;
};

export type NewSandbox = {
  name: string;
  baseUrl: string;
  token: string;
  machineKey?: string;
};

export type RenameSheetState = {
  visible: boolean;
  name: string;
  setName: (text: string) => void;
  hint: string;
  error: string | null;
  saving: boolean;
  save: () => void;
  close: () => void;
};

export type SandboxLink = "idle" | ConnectionState;

export type SandboxIssue = "unauthorized" | "incompatible";

export type IssueNotice = {
  title: string;
  message: string;
  actionLabel: string;
};

export type PairingPrefill = {
  url: string;
  name: string;
};

export type PairingField = "url" | "token" | "name";

export type PairingDraft = Record<PairingField, string>;

export type PairingErrors = Partial<Record<PairingField, string>>;

export type PairingStatus = "idle" | "validating" | "error" | "paired";

export type LogSource = { kind: "process" | "build"; id: string };

export type PageKind = "vnc" | "terminal" | "android" | "ios" | "desktop";

export type PageMessage =
  | { page: PageKind; kind: "state"; state: string }
  | { page: PageKind; kind: "need-ticket" }
  | { page: PageKind; kind: "exit"; code: number | null }
  | { page: PageKind; kind: "action"; action: VncAction };

export type PageInsets = { top: number; bottom: number };

export type PageConnection = "loading" | "connecting" | "connected" | "disconnected" | "exited";

export type ResourceGauge = {
  fraction: number;
  value: string;
  unit: string;
  caption: string;
};

export type TerminalLaunch = {
  kind: TerminalKind;
  projectId?: string;
  resumeSessionId?: string;
  forkSession?: boolean;
};

export type BuildTargetMeta = {
  label: string;
  platform: string;
};

export type BuildTargetOption = BuildTargetMeta & { target: BuildTarget };

export type ProjectField = "name" | "gitUrl" | "branch";

export type ProjectDraft = Record<ProjectField, string>;

export type ProjectDraftErrors = Partial<Record<ProjectField, string>>;

export type CloneJob = {
  projectId: string;
  processId: string;
  gitUrl: string;
};

export type DisplayOutage = {
  reason: "display" | "vnc";
  title: string;
  message: string;
};

export type MachineChoice = { id: string; label: string; detail: string; selected: boolean };

export type ProfileView = {
  name: string;
  tagline: string;
  team?: string;
  photo?: string;
};

export type ActivityRef =
  | { kind: "build"; id: string }
  | { kind: "run"; id: string }
  | { kind: "process"; id: string; projectId: string | null };

export type ActivityMetric = { id: string; value: string; label: string };

export type ActivityItemProps = {
  actor: string;
  action: string;
  target: string;
  timeAgo: string;
  photo?: string;
  metrics?: ActivityMetric[];
  testID?: string;
  onPress?: () => void;
};

export type ActivityEntry = {
  id: string;
  ref: ActivityRef;
  time: number;
  item: Omit<ActivityItemProps, "onPress" | "testID">;
};

export type ActivityActor = {
  name: string;
  photo?: string;
};

export type ActiveWork = {
  processes: ProcessInfo[];
  builds: BuildJob[];
  runs: AgentRun[];
};

export type ProjectActivity = "building" | "agent" | "running" | "failed" | "idle";

export type ProjectCardField = { caption: string; value: string; tone?: Tone; icon?: Icon };

export type ProjectCardModel = {
  id: string;
  title: string;
  subtitle?: string;
  badge?: BadgeProps;
  status: ProjectCardField;
  tag: ProjectCardField;
  detail: ProjectCardField;
  members: { id: string; name: string }[];
  membersTitle: string;
  membersCaption?: string;
  branch: string | null;
  dirty: boolean;
  confidential: boolean;
};
