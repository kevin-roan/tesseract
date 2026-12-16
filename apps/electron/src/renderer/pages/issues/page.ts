import { lazy } from "react";
import { definePage } from "../../app/define";
import { ISSUES_PAGE_ICON } from "../../features/issues/constants";
import { ISSUES_PAGE_LABELS } from "../../features/issues/labels";

export default definePage({
  id: "issues",
  title: ISSUES_PAGE_LABELS.title,
  icon: ISSUES_PAGE_ICON,
  section: "sandbox",
  order: 22,
  component: lazy(() => import("./IssuesPage")),
});
