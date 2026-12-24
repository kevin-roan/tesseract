import type { ChoiceOption } from "../../components/ChoiceDropdown";
import { SPEECH_RATES } from "./constants";
import { SPEECH_LABELS } from "./labels";

/** The preset speeds, plus the saved one when it is not a preset. */
export function rateOptions(rate: number): ChoiceOption[] {
  return [...new Set<number>([...SPEECH_RATES, rate])].sort((a, b) => a - b).map((value) => ({ id: String(value), label: SPEECH_LABELS.rate(value) }));
}
