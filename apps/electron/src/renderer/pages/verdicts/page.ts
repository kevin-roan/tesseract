import { lazy } from "react";
import { definePage } from "../../app/define";
import { VERDICT_ICON } from "../../features/verdicts/constants";
import { VERDICTS_LABELS } from "../../features/verdicts/labels";

export default definePage({
  id: "verdicts",
  title: VERDICTS_LABELS.title,
  icon: VERDICT_ICON,
  section: "sandbox",
  order: 12,
  component: lazy(() => import("./VerdictsPage")),
});
