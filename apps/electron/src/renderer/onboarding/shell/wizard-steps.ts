import { create } from "zustand";
import type { StepStatus } from "../../../shared/contracts/onboarding";
import { SANDBOX_ONBOARDING_STEPS, type OnboardingStepId } from "../../../shared/routes";
import type { OnboardingStepDefinition } from "../../app/define";
import { ONBOARDING_STEPS } from "../../app/registry/onboarding";
import { SANDBOX_TRACK_STATUSES } from "./constants";
import type { StepStatuses } from "./model";
import { useOnboardingState } from "./use-onboarding-state";

interface SandboxTrackStore {
  chosen: boolean;
  choose(): void;
  reset(): void;
}

export const useSandboxTrackStore = create<SandboxTrackStore>((set) => ({
  chosen: false,
  choose: () => set({ chosen: true }),
  reset: () => set({ chosen: false }),
}));

export function isSandboxStep(id: OnboardingStepId | null): boolean {
  return id !== null && SANDBOX_ONBOARDING_STEPS.includes(id);
}

export function sandboxStarted(statuses: StepStatuses): boolean {
  return SANDBOX_ONBOARDING_STEPS.some((id) => SANDBOX_TRACK_STATUSES.includes(statuses[id] as StepStatus));
}

const DIRECT_STEPS = ONBOARDING_STEPS.filter((step) => !isSandboxStep(step.id));

export function wizardSteps(sandbox: boolean): readonly OnboardingStepDefinition[] {
  return sandbox ? ONBOARDING_STEPS : DIRECT_STEPS;
}

export function useSandboxTrack(current: OnboardingStepId | null): boolean {
  const chosen = useSandboxTrackStore((store) => store.chosen);
  const statuses = useOnboardingState()?.statuses ?? {};
  return chosen || isSandboxStep(current) || sandboxStarted(statuses);
}
