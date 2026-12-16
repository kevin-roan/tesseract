import { ONBOARDING_STEP_IDS } from "../../../shared/routes";
import { onboardingStepEnabled, type FeatureFlags } from "../../../shared/features";
import type { OnboardingStepDefinition } from "../define";
import { runtime } from "../runtime";

const modules = import.meta.glob<{ default: OnboardingStepDefinition }>("../../onboarding/*/step.ts", { eager: true });

const REGISTERED: readonly OnboardingStepDefinition[] = Object.values(modules)
  .map((module) => module.default)
  .sort((a, b) => ONBOARDING_STEP_IDS.indexOf(a.id) - ONBOARDING_STEP_IDS.indexOf(b.id));

export function featureOnboardingSteps(features: FeatureFlags): readonly OnboardingStepDefinition[] {
  return REGISTERED.filter((step) => onboardingStepEnabled(step.id, features));
}

export const ONBOARDING_STEPS: readonly OnboardingStepDefinition[] = featureOnboardingSteps(runtime.features);

export function findOnboardingStep(id: string | undefined): OnboardingStepDefinition | undefined {
  return ONBOARDING_STEPS.find((step) => step.id === id);
}
