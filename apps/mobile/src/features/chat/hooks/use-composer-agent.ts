import { useCallback, useMemo, useState } from "react";
import { CLAUDE_EFFORTS, findProvider, modelFitsAgent, providerEfforts, type AgentKind, type AgentModel } from "@tesseract/protocol";
import type { Icon } from "phosphor-react-native";

import { useManageProviders } from "@/features/providers/hooks/use-manage-providers";
import { useProviders } from "@/features/providers/hooks/use-providers";
import type { ThemeColor } from "@/theme";

import { AGENT_DETAILS, AGENT_SHEET, DEFAULT_AGENT } from "../utils/agents";
import { DEFAULT_EFFORT_ID, EFFORT_NEEDS_MODEL_SHEET, EFFORT_SHEET, effortLabel, effortLook, effortOptions } from "../utils/efforts";
import { DEFAULT_MODEL_ID, isAgentModel, listedModels, modelOptions, modelSheet } from "../utils/models";
import type { ComposerOption } from "../utils/options";
import { legacyProviders, providerOptions, providerProblem, startingSelection, type RunChoice } from "../utils/providers";
import { useOpencodeModels } from "./use-opencode-models";

type ModelMenu = { id: string; label: string; icon?: Icon; options: ComposerOption[]; sheet: { title: string; footnote: string } };

type EffortMenu = { id: string; label: string | null; icon: Icon; iconColor: ThemeColor; options: ComposerOption[]; sheet: { title: string; footnote: string } };

type ComposerAgentOptions = {
  defaultAgent?: AgentKind | null;
  /** Provider the chat ran with; null is its agent's built-in one. */
  defaultProviderId?: string | null;
  defaultModel?: AgentModel | null;
  defaultEffort?: string | null;
  /** A follow-up keeps the provider its chat started with. */
  fixed?: boolean;
};

/** Model and effort belong to the provider they were picked for; `undefined` is not picked yet. */
type Picks = { providerId: string; model?: AgentModel | null; effort?: string | null };

/**
 * Which provider a message goes to, and the model and effort it asks for. A new chat follows the computer's default
 * until the user picks. A computer without providers offers Claude and opencode.
 */
export function useComposerAgent({
  defaultAgent = null,
  defaultProviderId = null,
  defaultModel = null,
  defaultEffort = null,
  fixed = false,
}: ComposerAgentOptions) {
  const { settings: saved, loading } = useProviders();
  const manage = useManageProviders();
  const [picks, setPicks] = useState<Picks | null>(null);

  const legacyAgent = (fixed ? null : picks?.providerId) ?? defaultAgent ?? DEFAULT_AGENT;
  const { models, efforts, available } = useOpencodeModels(!saved && !loading && legacyAgent === "opencode");
  const settings = useMemo(() => saved ?? legacyProviders({ models, efforts, available }), [saved, models, efforts, available]);

  const start = useMemo(
    () => startingSelection(settings, { agent: defaultAgent, providerId: defaultProviderId, model: defaultModel, effort: defaultEffort, fixed }),
    [settings, defaultAgent, defaultProviderId, defaultModel, defaultEffort, fixed],
  );
  const pickedId = !fixed && findProvider(settings, picks?.providerId)?.enabled ? picks!.providerId : null;
  const providerId = pickedId ?? start?.providerId ?? null;
  const provider = findProvider(settings, providerId);
  const agent = provider?.agent ?? defaultAgent ?? DEFAULT_AGENT;

  const fits = useCallback((id: string) => (!saved && agent === "claude" ? isAgentModel(id) : modelFitsAgent({ agent, model: id })), [saved, agent]);
  const picked = picks?.providerId === providerId ? picks : null;
  const inherited = start?.providerId === providerId ? start : null;
  const inheritedModel = inherited?.model && fits(inherited.model) ? inherited.model : null;
  const model = picked?.model === undefined ? inheritedModel : picked.model;
  const needsModel = agent === "opencode" && model === null;
  const effort = needsModel ? null : picked?.effort === undefined ? (inherited?.effort ?? null) : picked.effort;

  const pick = useCallback(
    (next: Omit<Picks, "providerId">) => {
      if (providerId === null) return;
      setPicks((current) => ({ ...(current?.providerId === providerId ? current : {}), providerId, ...next }));
    },
    [providerId],
  );

  const selectProvider = useCallback(
    (id: string) => {
      if (fixed || !findProvider(settings, id)?.enabled) return;
      setPicks((current) => (current?.providerId === id ? current : { providerId: id }));
    },
    [fixed, settings],
  );

  const selectModel = useCallback(
    (id: string) => {
      const next = id !== DEFAULT_MODEL_ID && fits(id) ? id : null;
      if (next === model) return pick({ model: next });
      const keepsEffort = effort !== null && providerEfforts(provider, next).includes(effort);
      pick({ model: next, effort: keepsEffort ? effort : null });
    },
    [fits, model, effort, provider, pick],
  );

  const selectEffort = useCallback((id: string) => pick({ effort: id === DEFAULT_EFFORT_ID ? null : id }), [pick]);

  /** Null for a model without effort levels. */
  const effortMenu = useMemo<EffortMenu | null>(() => {
    const levels = provider || agent !== "claude" ? providerEfforts(provider, model) : CLAUDE_EFFORTS;
    const listed = effort && !levels.includes(effort) ? [effort, ...levels] : levels;
    if (listed.length === 0 && !needsModel) return null;
    return {
      id: effort ?? DEFAULT_EFFORT_ID,
      label: effort ? effortLabel(effort) : null,
      ...effortLook(effort ?? DEFAULT_EFFORT_ID),
      options: effortOptions(needsModel ? [] : listed),
      sheet: needsModel ? EFFORT_NEEDS_MODEL_SHEET : EFFORT_SHEET,
    };
  }, [agent, provider, model, effort, needsModel]);

  const modelMenu = useMemo<ModelMenu>(() => {
    const source = provider ?? { agent, name: AGENT_DETAILS[agent].label };
    const options = modelOptions(source, listedModels(provider, model));
    const id = model ?? DEFAULT_MODEL_ID;
    const current = options.find((option) => option.id === id) ?? options[0]!;
    return { id, label: current.label, icon: current.icon, options, sheet: modelSheet(source) };
  }, [agent, provider, model]);

  const options = useMemo(() => providerOptions(settings), [settings]);
  /** An old controller, or one that could not say, is left to refuse what it cannot run. */
  const problem = useMemo(() => (saved || provider ? providerProblem(provider, fixed) : null), [saved, provider, fixed]);
  /** Named whenever the computer has providers; an older one knows only agents. */
  const sentProviderId = saved || providerId === defaultProviderId ? providerId : null;
  const request = useMemo<RunChoice>(
    () => ({ agent, ...(sentProviderId ? { providerId: sentProviderId } : {}), ...(model ? { model } : {}), ...(effort ? { effort } : {}) }),
    [agent, sentProviderId, model, effort],
  );

  return {
    agent: {
      ...AGENT_DETAILS[agent],
      /** The provider's id; a built-in one has its agent's name. */
      id: providerId ?? agent,
      kind: agent,
      label: provider?.name ?? AGENT_DETAILS[agent].label,
      options,
      sheet: AGENT_SHEET,
      fixed,
      select: selectProvider,
    },
    model: { ...modelMenu, value: model, select: selectModel },
    effort: effortMenu ? { ...effortMenu, value: effort, select: selectEffort } : null,
    /** What a run is started with. */
    request,
    problem,
    provider,
    /** A new chat's default is not known yet. */
    waiting: loading && !fixed,
    manage,
  };
}
