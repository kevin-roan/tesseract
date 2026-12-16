import type { Framework } from "@tesseract/protocol";
import {
  CircleDashedIcon,
  ClockIcon,
  PlayCircleIcon,
  WarningCircleIcon,
  CpuIcon,
  CubeIcon,
  HammerIcon,
  HardDrivesIcon,
  MemoryIcon,
  MonitorIcon,
  SparkleIcon,
  type Icon,
} from "phosphor-react-native";

import { brandLogo } from "@/components/ui/brand-logo";

import type { ProjectActivity } from "../types";

/** The desktop app's framework logos (`FRAMEWORK_LOGOS`). */
const FRAMEWORK_ICONS: Record<Framework, Icon> = {
  expo: brandLogo("react"),
  "react-native": brandLogo("react"),
  electron: brandLogo("electron"),
  vite: brandLogo("vite"),
  next: brandLogo("nextdotjs"),
  node: brandLogo("javascript"),
  android: brandLogo("android"),
  python: brandLogo("python"),
  flutter: brandLogo("flutter"),
  unknown: CubeIcon,
};

const PROJECT_ACTIVITY_ICONS: Record<ProjectActivity, Icon> = {
  building: HammerIcon,
  agent: SparkleIcon,
  running: PlayCircleIcon,
  failed: WarningCircleIcon,
  idle: CircleDashedIcon,
};

export const projectActivityIcon = (activity: ProjectActivity): Icon => PROJECT_ACTIVITY_ICONS[activity];

/** Any framework string the controller reports; one this app does not know shows a cube. */
export const frameworkIcon = (framework: string | null | undefined): Icon =>
  (framework ? FRAMEWORK_ICONS[framework as Framework] : undefined) ?? FRAMEWORK_ICONS.unknown;

export const ResourceIcons = {
  cpu: CpuIcon,
  memory: MemoryIcon,
  disk: HardDrivesIcon,
  display: MonitorIcon,
  uptime: ClockIcon,
} as const satisfies Record<string, Icon>;
