import { parseWhen } from "../../../../app/shortcuts";
import { WHEN_PRESETS } from "../constants";
import { KEY_ERRORS, KEYBINDINGS_LABELS as L } from "../labels";

export const whenLabel = (when: string): string => when || L.always;

export const whenError = (when: string): string | null => (parseWhen(when) ? null : KEY_ERRORS.when);

/** The presets, with the current expression first when it is not one of them. */
export const whenChoices = (current: string): readonly string[] => (WHEN_PRESETS.includes(current) ? WHEN_PRESETS : [current, ...WHEN_PRESETS]);
