import { enabledProviders, type Provider } from "@tesseract/protocol";
import { useCallback, useMemo } from "react";
import { PROVIDER_LABELS } from "../labels";
import { pickModel, resolveChoice, runProvider, startChoice, type AgentChoice, type StartChoice } from "../providers";
import { useAgentProviders } from "./use-agent-providers";

export interface AgentChoiceState {
  /** The ones that are turned on. */
  providers: readonly Provider[];
  /** The chosen one; null when every provider is off. */
  provider: Provider | null;
  choice: AgentChoice | null;
  /** What a start request sends; empty until the default is known, which leaves the choice to the controller. */
  start: StartChoice;
  loading: boolean;
  /** Why nothing can be started. */
  locked: string | null;
  manage: (() => void) | null;
  pick(provider: Provider, model: string): void;
  setEffort(effort: string): void;
}

/** What a new chat runs with: the default provider until the user picks, and again when the picked one is turned off or deleted. */
export function useAgentChoice(picked: AgentChoice | null, onPick: (choice: AgentChoice) => void): AgentChoiceState {
  const { settings, loading, manage } = useAgentProviders();
  const choice = useMemo(() => (loading && picked ? picked : resolveChoice(settings, picked)), [settings, loading, picked]);
  const start = useMemo(() => (choice && (picked || !loading) ? startChoice(choice) : {}), [choice, picked, loading]);
  const providers = useMemo(() => enabledProviders(settings), [settings]);
  const effort = choice?.effort ?? "";
  return {
    providers,
    provider: choice ? runProvider(settings, choice) : null,
    choice,
    start,
    loading,
    locked: choice ? null : PROVIDER_LABELS.allOff,
    manage,
    pick: useCallback((provider, model) => onPick(pickModel(provider, model, effort)), [onPick, effort]),
    setEffort: useCallback((next) => choice && onPick({ ...choice, effort: next }), [onPick, choice]),
  };
}
