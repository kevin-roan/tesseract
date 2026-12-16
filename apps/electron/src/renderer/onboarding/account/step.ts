import { lazy } from "react";
import { defineOnboardingStep } from "../../app/define";
import { ONBOARDING_LABELS } from "../labels";

export default defineOnboardingStep({
  id: "account",
  title: ONBOARDING_LABELS.titles.account,
  railLabel: ONBOARDING_LABELS.rail.account,
  icon: "assignee",
  optional: true,
  component: lazy(() => import("./AccountStep")),
});
