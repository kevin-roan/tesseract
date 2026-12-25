import { useCallback, useEffect, useMemo, useState } from "react";
import { useWindowDimensions } from "react-native";
import type { TesseractClient } from "@tesseract/client";
import type { DevicePageCommand, DevicePageState } from "@tesseract/protocol";

import { useWebPageSession } from "@/features/sandbox/hooks/use-web-page-session";
import { pageTone, stateLabel } from "@/features/sandbox/utils/states";
import { deviceCommandMessage, deviceCommandScript } from "@/features/sandbox/utils/web-bridge";
import { originOf } from "@/lib/url";

import { hostKeys } from "../api/query-keys";
import type { DeviceSurface, HostDeviceKind } from "../types";
import { HOST_DEVICE_COPY } from "../utils/content";
import { parseDeviceState } from "../utils/device-page";
import { HOST_DEVICES } from "../utils/devices";
import { useHostClient } from "./use-host-client";

const UNSUPPORTED = new Error(HOST_DEVICE_COPY.unsupported);

export type DeviceSessionOptions = {
  kind: HostDeviceKind;
  serial?: string;
  /** Pins the paired computer; the active one by default. */
  sandboxId?: string;
  surface: DeviceSurface;
};

/** One `/ui/android` or `/ui/ios` page: its URL, the state it reports and the commands it takes. */
export function useDeviceSession({ kind, serial, sandboxId, surface }: DeviceSessionOptions) {
  const spec = HOST_DEVICES[kind];
  const { host, hydrated, client } = useHostClient(sandboxId);
  const window = useWindowDimensions();
  const [maxSize] = useState(() => spec?.maxSize(window.width, window.height, window.scale) ?? 0);

  const target = useMemo(
    () => ({
      key: host ? [...hostKeys.page(host, kind), serial ?? null, surface] : hostKeys.root,
      client,
      origin: host ? originOf(host.baseUrl) : null,
    }),
    [host, client, kind, serial, surface],
  );
  const build = useCallback(
    (client: TesseractClient) => (spec ? spec.pageUrl(client, maxSize, serial) : Promise.reject(UNSUPPORTED)),
    [spec, maxSize, serial],
  );
  const page = useWebPageSession(kind, kind, build, client !== null && spec !== null, undefined, target);
  const { surfaceRef, handleMessage: handlePageMessage, url } = page;

  const [reported, setReported] = useState<{ url: string | null; state: DevicePageState } | null>(null);
  const state = reported && reported.url === url ? reported.state : null;

  const handleMessage = useCallback(
    (raw: string) => {
      const next = parseDeviceState(raw, kind);
      if (next) setReported({ url, state: next });
      handlePageMessage(raw);
    },
    [handlePageMessage, kind, url],
  );

  const send = useCallback(
    (command: DevicePageCommand) => {
      const surface = surfaceRef.current;
      if (!surface?.run(deviceCommandScript(command))) surface?.post(deviceCommandMessage(command));
    },
    [surfaceRef],
  );

  const takesCommands = state?.commands === true;
  useEffect(() => {
    if (takesCommands) send({ kind: "key-bar", visible: false });
  }, [takesCommands, url, send]);

  return {
    page: spec ? { ...page, handleMessage } : { ...page, handleMessage, error: UNSUPPORTED, isLoading: false },
    title: spec?.title ?? null,
    state,
    takesCommands,
    connected: page.connection === "connected",
    badge: { label: stateLabel(page.connection), tone: pageTone(page.connection) },
    send,
    host,
    hydrated,
    client,
  };
}
