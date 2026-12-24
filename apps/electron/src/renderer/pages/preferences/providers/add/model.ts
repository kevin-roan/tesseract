import {
  AGENT_KINDS,
  PROVIDER_DRIVERS,
  ProviderIdSchema,
  providerIdFromName,
  type AgentKind,
  type CreateProvider,
  type Provider,
  type ProviderConfig,
} from "@tesseract/protocol";
import type { ChoiceOption } from "../../../../components/ChoiceDropdown";
import { ADD_LABELS } from "../labels";
import type { RuntimeDraft } from "../model";

export interface AddForm extends RuntimeDraft {
  agent: AgentKind;
  name: string;
  /** Null follows the name. */
  id: string | null;
  accentColor: string | null;
  apiKey: string;
}

export type AddErrors = Partial<Record<"name" | "id", string>>;

export const ADDABLE_AGENTS: readonly ChoiceOption<AgentKind>[] = AGENT_KINDS.filter((agent) => PROVIDER_DRIVERS[agent].multiple).map((agent) => ({
  id: agent,
  label: PROVIDER_DRIVERS[agent].label,
}));

export const EMPTY_ADD_FORM: AddForm = {
  agent: ADDABLE_AGENTS[0]!.id,
  name: "",
  id: null,
  accentColor: null,
  apiKey: "",
  binaryPath: "",
  homePath: "",
  launchArgs: "",
};

const idsOf = (providers: readonly Provider[]) => providers.map((provider) => provider.id);

export function formId(form: AddForm, providers: readonly Provider[]): string {
  if (form.id !== null) return form.id.trim();
  return form.name.trim() ? providerIdFromName(form.name, form.agent, idsOf(providers)) : "";
}

export function addErrors(form: AddForm, providers: readonly Provider[]): AddErrors {
  const { errors } = ADD_LABELS;
  const id = formId(form, providers);
  const result: AddErrors = {};
  if (!form.name.trim()) result.name = errors.name;
  if ((form.name.trim() || form.id !== null) && !ProviderIdSchema.safeParse(id).success) result.id = errors.id;
  else if (idsOf(providers).includes(id)) result.id = errors.taken;
  return result;
}

export function createBody(form: AddForm, providers: readonly Provider[], config: Partial<ProviderConfig> | null): CreateProvider & { id: string } {
  const { apiKeyEnv } = PROVIDER_DRIVERS[form.agent];
  const key = form.apiKey.trim();
  return {
    agent: form.agent,
    name: form.name.trim(),
    id: formId(form, providers),
    enabled: true,
    ...(form.accentColor ? { accentColor: form.accentColor } : {}),
    ...(config ? { config } : {}),
    ...(apiKeyEnv && key ? { env: [{ name: apiKeyEnv, secret: true, value: key }] } : {}),
  };
}
