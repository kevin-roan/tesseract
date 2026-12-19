import { lazy } from "react";
import { definePage } from "../../app/define";
import { HOST_RUN_LABELS } from "../../features/host-run/labels";

export default definePage({
  id: "host-run",
  title: HOST_RUN_LABELS.title,
  icon: "play",
  section: "host",
  order: 45,
  component: lazy(() => import("./HostRunPage")),
});
