import { lazy } from "react";
import { definePage } from "../../app/define";
import { INBOX_ICON } from "../../features/inbox/constants";
import { INBOX_LABELS } from "../../features/inbox/labels";

export default definePage({
  id: "inbox",
  title: INBOX_LABELS.title,
  icon: INBOX_ICON,
  section: "sandbox",
  order: 5,
  component: lazy(() => import("./InboxPage")),
});
