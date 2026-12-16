import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ControllerDevice } from "@tesseract/protocol";
import { controllerFetch, useConnectionSnapshot } from "../../../../app/data";
import { errorMessage } from "../../../../components/FormDialog";
import { usePreferencesToast } from "../../shared/use-preferences-toast";
import { PHONES_QUERY_KEY } from "./constants";
import { PHONES_LABELS as L } from "./labels";
import { forgetPhone, listPhones, PhonesUnsupportedError } from "./model";

/** Phones that claimed a device token on the active machine (sandbox or this computer's host workspace). */
export function usePhones() {
  const queryClient = useQueryClient();
  const toast = usePreferencesToast();
  const config = useConnectionSnapshot().data?.config ?? null;
  const target = config ? { apiUrl: config.apiUrl, token: config.token } : null;
  const key = [PHONES_QUERY_KEY, target?.apiUrl ?? null] as const;
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => listPhones(controllerFetch(), target!, signal),
    enabled: target !== null,
    retry: false,
    staleTime: 0,
  });
  const forget = useMutation({
    mutationFn: (device: ControllerDevice) => forgetPhone(controllerFetch(), target!, device.id),
    onSuccess: (_result, device) => {
      queryClient.setQueryData<ControllerDevice[]>(key, (list) => list?.filter((item) => item.id !== device.id));
      toast(L.forgotten(device.name));
    },
    onError: (error) => toast(L.forgetFailed(errorMessage(error)), true),
  });
  const unsupported = query.error instanceof PhonesUnsupportedError;
  return {
    visible: target !== null && !unsupported,
    phones: query.data ?? [],
    loading: query.isLoading,
    error: query.error && !unsupported ? L.loadFailed(errorMessage(query.error)) : null,
    busy: forget.isPending,
    forget: (device: ControllerDevice) => forget.mutate(device),
  };
}
