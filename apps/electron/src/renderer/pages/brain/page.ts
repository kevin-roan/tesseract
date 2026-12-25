import { lazy } from "react";
import { definePage } from "../../app/define";
import { BRAIN_ICON } from "../../features/brain/constants";
import { BRAIN_LABELS } from "../../features/brain/labels";

export default definePage({
  id: "brain",
  title: BRAIN_LABELS.title,
  icon: BRAIN_ICON,
  section: "sandbox",
  order: 13,
  component: lazy(() => import("./BrainPage")),
});
