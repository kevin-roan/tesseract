import { lazy, Suspense } from "react";

const BrainWatcher = lazy(() => import("@/features/brain/components/brain-watcher"));
const ConnectionIsland = lazy(() => import("@/features/connection/components/connection-island"));
const InboxNotifier = lazy(() => import("@/features/inbox/components/inbox-notifier"));
const MachineLinker = lazy(() => import("@/features/machines/components/machine-linker"));
const FloatingScreenHost = lazy(() => import("@/features/floating-screen/components/floating-screen-host"));
const IslandHost = lazy(() => import("@/features/island/components/island-host"));
const WidgetBridge = lazy(() => import("@/features/widgets/components/widget-bridge"));
const UpdatePrompt = lazy(() => import("@/features/settings/components/update-prompt"));

/** App-wide hosts the first screen does not need; their code loads when this mounts. */
export default function DeferredHosts() {
  return (
    <Suspense fallback={null}>
      <InboxNotifier />
      <BrainWatcher />
      <MachineLinker />
      <FloatingScreenHost />
      <IslandHost />
      <WidgetBridge />
      <UpdatePrompt />
      <ConnectionIsland />
    </Suspense>
  );
}
