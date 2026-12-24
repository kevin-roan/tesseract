import { useMutation, useMutationState, useQueryClient } from "@tanstack/react-query";
import type { TesseractClient } from "@tesseract/client";
import type { CreateProvider, ProviderSelection, ProviderSettings, UpdateProvider } from "@tesseract/protocol";
import { useMemo } from "react";
import { useApiClient } from "../../../app/data";
import { updateProviderIn } from "../apply-update";
import { PROVIDER_CHANGE_KEY, PROVIDER_CHANGE_SCOPE, PROVIDER_REFRESH_KEY } from "../constants";
import { PROVIDER_ERRORS } from "../labels";
import { writeProviders } from "../sync";

interface ProviderChange {
  client: TesseractClient;
  providerId: string | null;
  apply(settings: ProviderSettings): ProviderSettings;
  send(client: TesseractClient): Promise<ProviderSettings>;
}

export interface ProviderActions {
  /** The saved settings with the changes still being sent. */
  settings: ProviderSettings | undefined;
  isSaving(id: string): boolean;
  refreshing: boolean;
  /** True once saved; `onError` gets a failure. */
  update(id: string, body: UpdateProvider): Promise<boolean>;
  setDefault(selection: ProviderSelection): Promise<boolean>;
  remove(id: string): Promise<boolean>;
  refresh(id?: string): Promise<boolean>;
  /** Rejects when it fails, for a form to show. */
  create(body: CreateProvider): Promise<void>;
}

const same = (settings: ProviderSettings) => settings;

/** Changes go out one at a time and show at once, so quick clicks build on each other. */
export function useProviderActions(saved: ProviderSettings | undefined, onError: (error: unknown) => void): ProviderActions {
  const queryClient = useQueryClient();
  const client = useApiClient();
  const { mutateAsync: change } = useMutation({
    mutationKey: PROVIDER_CHANGE_KEY,
    scope: { id: PROVIDER_CHANGE_SCOPE },
    networkMode: "always",
    mutationFn: (request: ProviderChange) => request.send(request.client),
    onSuccess: (settings, request) => writeProviders(queryClient, request.client.baseUrl, settings),
  });
  const { mutateAsync: refresh, isPending: refreshing } = useMutation({
    mutationKey: PROVIDER_REFRESH_KEY,
    networkMode: "always",
    mutationFn: (request: { client: TesseractClient; id?: string }) => request.client.refreshProviders(request.id ? { id: request.id } : {}),
    onSuccess: (settings, request) => writeProviders(queryClient, request.client.baseUrl, settings),
  });
  const changes = useMutationState({
    filters: { mutationKey: PROVIDER_CHANGE_KEY, status: "pending" },
    select: (mutation) => mutation.state.variables as ProviderChange,
  });
  const pending = changes.filter((request) => request.client.baseUrl === client?.baseUrl);
  const settings = saved && pending.reduce((current, request) => request.apply(current), saved);

  const actions = useMemo(() => {
    const send = async (request: Omit<ProviderChange, "client">) => {
      if (!client) throw new Error(PROVIDER_ERRORS.notConnected);
      await change({ ...request, client });
    };
    const attempt = (work: Promise<unknown>) =>
      work.then(
        () => true,
        (error: unknown) => {
          onError(error);
          return false;
        },
      );
    return {
      update: (id: string, body: UpdateProvider) =>
        attempt(send({ providerId: id, apply: (current) => updateProviderIn(current, id, body), send: (api) => api.updateProvider(id, body) })),
      setDefault: (selection: ProviderSelection) =>
        attempt(send({ providerId: null, apply: (current) => ({ ...current, defaultSelection: selection }), send: (api) => api.setDefaultProvider(selection) })),
      remove: (id: string) => attempt(send({ providerId: id, apply: same, send: (api) => api.deleteProvider(id) })),
      refresh: (id?: string) => attempt(client ? refresh({ client, id }) : Promise.reject(new Error(PROVIDER_ERRORS.notConnected))),
      create: (body: CreateProvider) => send({ providerId: null, apply: same, send: (api) => api.createProvider(body) }),
    };
  }, [change, client, onError, refresh]);

  return { ...actions, settings, refreshing, isSaving: (id) => pending.some((request) => request.providerId === id) };
}
