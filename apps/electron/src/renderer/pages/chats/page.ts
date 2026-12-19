import { lazy } from "react";
import { definePage } from "../../app/define";
import { CHATS_LABELS } from "../../features/overview/labels";

export default definePage({
  id: "chats",
  title: CHATS_LABELS.title,
  icon: "chat",
  section: "sandbox",
  order: 11,
  component: lazy(() => import("./ChatsPage")),
});
