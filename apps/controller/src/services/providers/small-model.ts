import type { ProviderModel } from "@tesseract/protocol";

export type SmallModel = { model?: string; effort?: string };

const SMALL_NAME = /(?:^|[-_/.\s])(?:haiku|mini|nano|flash|lite)(?=$|[-_/.:\s\d])/i;
const LEVEL_SUFFIX = /-(?:low|medium|high|xhigh|max)$/;
const LOW = "low";

/** "anthropic" of "anthropic/claude-opus-5-6": the service an OpenCode model runs on. */
const serviceOf = (id: string) => (id.includes("/") ? id.slice(0, id.indexOf("/")) : null);

/**
 * The quickest model for a small job, by name, as the CLIs don't say which are small: one of the same service as the
 * chat's model, else the chat's model itself, with little thinking where that can be set.
 */
export function pickSmallModel(models: readonly ProviderModel[], chatModel: string | undefined): SmallModel {
  const service = chatModel === undefined ? null : serviceOf(chatModel);
  const small = models.filter(({ id, hidden }) => !hidden && SMALL_NAME.test(id) && serviceOf(id) === service);
  const lowOfChat = chatModel?.replace(LEVEL_SUFFIX, `-${LOW}`);
  const picked = small.find(({ id }) => id.endsWith(`-${LOW}`)) ?? small[0] ?? models.find(({ id }) => id === lowOfChat);
  const model = picked?.id ?? chatModel;
  return { ...(model ? { model } : {}), ...(picked?.efforts.includes(LOW) ? { effort: LOW } : {}) };
}
