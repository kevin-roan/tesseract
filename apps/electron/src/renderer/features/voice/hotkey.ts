import type { ResolvedBinding } from "../../app/shortcuts/bindings";
import { matchesAccelerator, type Accelerator, type KeyInput } from "../../app/shortcuts/match";
import type { KeyContextValues } from "../../app/shortcuts/when";
import { typesText } from "../vim/dom/attributes";
import { SPACE_CODE } from "./constants";

/** A pressed chord: the key, and the modifiers that go with it. */
export interface HeldHotkey {
  code: string;
  accelerator: Accelerator;
}

/** The voiceDictate binding this press belongs to. A hold needs one stroke, so sequences never match. */
export function pressedVoiceHotkey(event: KeyInput, bindings: readonly ResolvedBinding[], contexts: KeyContextValues): HeldHotkey | null {
  // Option+Space types a no-break space on a Mac.
  const input = { ...pickInput(event), key: event.code === SPACE_CODE ? " " : event.key };
  const binding = bindings.find(
    ({ id, accelerators, test }) => id === "voiceDictate" && accelerators.length === 1 && matchesAccelerator(accelerators[0]!, input) && test(contexts),
  );
  return binding ? { code: event.code, accelerator: binding.accelerators[0]! } : null;
}

const pickInput = ({ key, code, ctrlKey, metaKey, shiftKey, altKey }: KeyInput): KeyInput => ({ key, code, ctrlKey, metaKey, shiftKey, altKey });

/** Releasing any key of the chord ends a push-to-talk hold. */
export function releasesVoiceHotkey(event: Pick<KeyboardEvent, "code" | "key">, { code, accelerator }: HeldHotkey): boolean {
  return (
    event.code === code ||
    (accelerator.alt && event.key === "Alt") ||
    (accelerator.ctrl && event.key === "Control") ||
    (accelerator.shift && event.key === "Shift") ||
    (accelerator.meta && event.key === "Meta")
  );
}

/** Plain Space (no modifiers), the key that opens voice mode when held in an empty composer. */
export function isPlainSpace(event: Pick<KeyboardEvent, "code" | "altKey" | "ctrlKey" | "metaKey" | "shiftKey"> & { isComposing?: boolean }): boolean {
  return event.code === SPACE_CODE && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.isComposing;
}

/** Hold-Space only claims an empty composer that takes dictation, so typing spaces in a draft is never intercepted. */
export function isEmptyComposerField(target: EventTarget | null): boolean {
  return target instanceof HTMLTextAreaElement && target.hasAttribute("data-voice-field") && typesText(target) && target.value.trim() === "";
}
