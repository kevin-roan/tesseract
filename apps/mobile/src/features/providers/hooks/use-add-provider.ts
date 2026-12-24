import { useCallback, useMemo, useState } from "react";
import { LIMITS, PROVIDER_DRIVERS, providerIdFromName, type AgentKind } from "@tesseract/protocol";

import { AGENT_DETAILS } from "@/features/chat/utils/agents";
import { useCreateProvider } from "@/features/sandbox/hooks/use-sandbox-mutations";
import { useSandboxNavigation } from "@/features/sandbox/hooks/use-sandbox-navigation";
import { describeError } from "@/features/sandbox/utils/errors";

import { ADDABLE_AGENTS, RESERVED_PROVIDER_IDS } from "../utils/constants";
import { PROVIDERS_COPY } from "../utils/content";
import { useProviders } from "./use-providers";

export function useAddProvider() {
  const nav = useSandboxNavigation();
  const { settings } = useProviders();
  const { mutate, isPending, error } = useCreateProvider();
  const [agent, setAgent] = useState<AgentKind>(ADDABLE_AGENTS[0]!);
  const [name, setName] = useState("");

  const providers = settings?.providers;
  const trimmed = name.trim();
  const taken = providers?.some((provider) => provider.name.toLowerCase() === trimmed.toLowerCase()) ?? false;
  const id = useMemo(
    () => (trimmed ? providerIdFromName(trimmed, agent, [...RESERVED_PROVIDER_IDS, ...(providers ?? []).map((provider) => provider.id)]) : null),
    [trimmed, agent, providers],
  );
  const agents = useMemo(
    () => ADDABLE_AGENTS.map((kind) => ({ id: kind, label: AGENT_DETAILS[kind].label, detail: AGENT_DETAILS[kind].description, icon: AGENT_DETAILS[kind].icon, selected: kind === agent })),
    [agent],
  );
  const selectAgent = useCallback((next: string) => {
    const kind = ADDABLE_AGENTS.find((candidate) => candidate === next);
    if (kind) setAgent(kind);
  }, []);

  const canCreate = providers !== undefined && id !== null && !taken && !isPending;
  const { replaceWithProvider } = nav;
  const create = useCallback(() => {
    if (canCreate) mutate({ agent, name: trimmed, id }, { onSuccess: () => replaceWithProvider(id) });
  }, [canCreate, mutate, agent, trimmed, id, replaceWithProvider]);

  return {
    back: nav.back,
    agents,
    selectAgent,
    name: {
      value: name,
      onChange: setName,
      placeholder: PROVIDERS_COPY.addNamePlaceholder(PROVIDER_DRIVERS[agent].label),
      maxLength: LIMITS.maxNameLength,
      hint: id ? PROVIDERS_COPY.addId(id) : undefined,
      error: trimmed && taken ? PROVIDERS_COPY.nameTaken : undefined,
    },
    create,
    canCreate,
    creating: isPending,
    error: error ? describeError(error) : null,
  };
}
