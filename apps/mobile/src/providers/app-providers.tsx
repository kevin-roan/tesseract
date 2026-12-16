import type { ReactNode } from "react";
import { ShimmerProvider } from "react-native-fast-shimmer";

import { AccountDevicesBridge } from "@/features/account-devices";
import SandboxEventsBridge from "@/features/sandbox/components/sandbox-events-bridge";
import { TailnetBridge } from "@/features/tailnet";

import QueryProvider from "./query-provider";

export default function AppProviders({ children }: { children: ReactNode }) {
  return (
    <QueryProvider>
      <TailnetBridge />
      <AccountDevicesBridge />
      <SandboxEventsBridge />
      <ShimmerProvider duration={1400}>{children}</ShimmerProvider>
    </QueryProvider>
  );
}
