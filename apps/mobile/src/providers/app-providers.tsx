import type { ReactNode } from "react";
import { ShimmerProvider } from "react-native-fast-shimmer";
import { KeyboardProvider } from "react-native-keyboard-controller";

import { AccountDevicesBridge } from "@/features/account-devices";
import SandboxEventsBridge from "@/features/sandbox/components/sandbox-events-bridge";
import { TailnetBridge } from "@/features/tailnet";

import KeyboardCoverProvider from "./keyboard-cover-provider";
import QueryProvider from "./query-provider";

export default function AppProviders({ children }: { children: ReactNode }) {
  return (
    <QueryProvider>
      <TailnetBridge />
      <AccountDevicesBridge />
      <SandboxEventsBridge />
      <KeyboardProvider>
        <KeyboardCoverProvider>
          <ShimmerProvider duration={1400}>{children}</ShimmerProvider>
        </KeyboardCoverProvider>
      </KeyboardProvider>
    </QueryProvider>
  );
}
