import { useQuery } from "@tanstack/react-query";
import { ControllerDeviceListSchema, restPaths, type ControllerDevice } from "@tesseract/protocol";
import { controllerFetch } from "../../../app/data/client";
import { DATA_KEYS, useConnectionSnapshot } from "../../../app/data";

/** `GET /v1/auth/devices` of the active controller: the phones that claimed or paired with it. */
export function usePairedDevices() {
  const config = useConnectionSnapshot().data?.config ?? null;
  return useQuery({
    queryKey: DATA_KEYS.api(config?.apiUrl ?? "none", "auth", "devices"),
    enabled: config !== null,
    retry: false,
    queryFn: async ({ signal }): Promise<ControllerDevice[]> => {
      if (!config) return [];
      const url = `${config.apiUrl.replace(/\/+$/, "")}${restPaths.authDevices()}`;
      const response = await controllerFetch()(url, { method: "GET", headers: { Authorization: `Bearer ${config.token}` }, signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return ControllerDeviceListSchema.parse(JSON.parse(await response.text())).devices;
    },
  });
}
