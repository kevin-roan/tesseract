import { Redirect } from "expo-router";

import DisplayView from "@/features/sandbox/components/display-view";
import { useSandboxRuntime } from "@/features/sandbox/hooks/use-sandbox-runtime";

export default function DisplayScreen() {
  const { onHost, sandbox } = useSandboxRuntime();
  if (onHost && !sandbox) return <Redirect href="/" />;
  return <DisplayView />;
}
