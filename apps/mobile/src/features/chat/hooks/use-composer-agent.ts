import { useCallback, useMemo, useState } from "react";
import type { AgentKind, AgentModel } from "@tesseract/protocol";
import type { Icon } from "phosphor-react-native";

import { AGENT_DETAILS, AGENT_OPTIONS, AGENT_SHEET, DEFAULT_AGENT, isAgentKind } from "../utils/agents";
import {
  AGENT_MODEL_DETAILS,
  AGENT_MODEL_OPTIONS,
  AGENT_MODEL_SHEET,
  DEFAULT_MODEL_ID,
  isAgentModel,
  isOpencodeModel,
  modelId,
  OPENCODE_MODEL_SHEET,
  opencodeModelOption,
  opencodeModelOptions,
} from "../utils/models";
import type { ComposerOption } from "../utils/options";
import { useOpencodeModels } from "./use-opencode-models";

type ModelMenu = { id: string; label: string; icon?: Icon; options: ComposerOption[]; sheet: { title: string; footnote: string } };

type ComposerAgentOptions = {
  defaultAgent?: AgentKind | null;
  defaultModel?: AgentModel | null;
  /** A follow-up keeps the agent its chat started with. */
  fixed?: boolean;
};

function fitsAgent(agent: AgentKind, model: string): boolean {
  return agent === "opencode" ? isOpencodeModel(model) : isAgentModel(model);
}

/** Which agent a message goes to, and the model it asks for; switching agents drops the model picked for the other. */
export function useComposerAgent({ defaultAgent = null, defaultModel = null, fixed = false }: ComposerAgentOptions) {
  const [chosenAgent, setChosenAgent] = useState<AgentKind | null>(null);
  const [chosenModel, setChosenModel] = useState<AgentModel | null | undefined>(undefined);

  const agent = (fixed ? defaultAgent : chosenAgent ?? defaultAgent) ?? DEFAULT_AGENT;
  const fallbackModel = defaultModel && fitsAgent(agent, defaultModel) ? defaultModel : null;
  const model = chosenModel === undefined ? fallbackModel : chosenModel;
  const opencode = useOpencodeModels(agent === "opencode");

  const selectAgent = useCallback(
    (id: string) => {
      if (fixed || !isAgentKind(id)) return;
      if (id !== agent) setChosenModel(undefined);
      setChosenAgent(id);
    },
    [fixed, agent],
  );

  const selectModel = useCallback(
    (id: string) => setChosenModel(id !== DEFAULT_MODEL_ID && fitsAgent(agent, id) ? id : null),
    [agent],
  );

  const modelMenu = useMemo<ModelMenu>(() => {
    if (agent === "claude") {
      const id = modelId(model !== null && isAgentModel(model) ? model : null);
      const { label, icon } = AGENT_MODEL_DETAILS[id];
      return { id, label, icon, options: AGENT_MODEL_OPTIONS, sheet: AGENT_MODEL_SHEET };
    }
    const options = opencodeModelOptions(model && !opencode.models.includes(model) ? [model, ...opencode.models] : opencode.models);
    const current = model ? opencodeModelOption(model) : options[0]!;
    return { id: model ?? DEFAULT_MODEL_ID, label: current.label, icon: current.icon, options, sheet: OPENCODE_MODEL_SHEET };
  }, [agent, model, opencode.models]);

  return {
    agent: {
      id: agent,
      ...AGENT_DETAILS[agent],
      options: AGENT_OPTIONS,
      sheet: AGENT_SHEET,
      fixed,
      unavailable: agent === "opencode" && !opencode.available,
      select: selectAgent,
    },
    model: { ...modelMenu, value: model, select: selectModel },
  };
}
