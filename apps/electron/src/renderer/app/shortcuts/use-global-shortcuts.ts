import { useEffect, useRef } from "react";
import { accelGuard, isGuardExempt } from "../../components/AccelGuard";
import { openDialogCount } from "../../components/DialogShell";
import "../../lib/key-capture";
import { currentPlatform } from "../runtime";
import { usePaletteStore } from "../palette/store";
import { matchStroke, type ResolvedBinding } from "./bindings";
import { runKeyCommand } from "./command-bus";
import { MODIFIER_KEYS, SHORTCUTS } from "./constants";
import { keyContextValues } from "./context";
import { handledByNativeMenu } from "./match";
import { useKeySequence } from "./sequence-store";
import type { ShortcutActions } from "./use-shortcut-actions";
import type { KeyContextValues } from "./when";

export type ShortcutPhase = "capture" | "bubble";

function availableInDialog(binding: ResolvedBinding): boolean {
  if (openDialogCount() === 0) return true;
  if (binding.id === "palette") return usePaletteStore.getState().open && binding.strokes.length === 1;
  return SHORTCUTS[binding.id].inDialog === true;
}

/** Terminals and Vim fields swallow keys, so their shortcuts run before them; the rest wait until the focused control had its turn. */
function phaseOf(binding: ResolvedBinding, contexts: KeyContextValues): ShortcutPhase {
  if (binding.strokes.length > 1 || contexts.terminalFocus) return "capture";
  return contexts.vimNormal && binding.when.includes("vimNormal") ? "capture" : "bubble";
}

export type ShortcutOutcome = { kind: "run"; binding: ResolvedBinding } | { kind: "pending" } | { kind: "cancel" } | null;

/** Decides what a key press does, advancing the pending sequence. Anything but null consumes the key. */
export function resolveKeyPress(event: KeyboardEvent, bindings: readonly ResolvedBinding[], phase: ShortcutPhase): ShortcutOutcome {
  if (event.isComposing || event.defaultPrevented) return null;
  const sequence = useKeySequence.getState();
  const depth = sequence.strokes.length;
  if (depth > 0) {
    if (phase === "bubble") return null;
    if (MODIFIER_KEYS.includes(event.key)) return null;
    if (event.repeat) return { kind: "pending" };
    const matched = matchStroke(sequence.candidates, depth, event);
    if (event.key === "Escape" || matched.length === 0) {
      sequence.reset();
      return { kind: "cancel" };
    }
    const done = matched.find((binding) => binding.strokes.length === depth + 1);
    if (done) {
      sequence.reset();
      return { kind: "run", binding: done };
    }
    sequence.advance(matched[0]!.strokes[depth]!, matched);
    return { kind: "pending" };
  }

  const contexts = keyContextValues();
  if (accelGuard.active && !contexts.terminalFocus && !isGuardExempt(event)) return null;
  const platform = currentPlatform();
  const matched = matchStroke(bindings, 0, event).filter(
    (binding) =>
      phaseOf(binding, contexts) === phase &&
      binding.id !== "voiceDictate" &&
      binding.test(contexts) &&
      availableInDialog(binding) &&
      !handledByNativeMenu(binding.keys, platform) &&
      (!event.repeat || SHORTCUTS[binding.id].repeat),
  );
  const chained = matched.filter((binding) => binding.strokes.length > 1);
  if (chained.length > 0) {
    sequence.advance(chained[0]!.strokes[0]!, chained);
    return { kind: "pending" };
  }
  return matched[0] ? { kind: "run", binding: matched[0] } : null;
}

export function useGlobalShortcuts(bindings: readonly ResolvedBinding[], actions: ShortcutActions): void {
  const latest = useRef({ bindings, actions });
  useEffect(() => {
    latest.current = { bindings, actions };
  });
  useEffect(() => {
    const listen = (phase: ShortcutPhase) => (event: KeyboardEvent) => {
      const outcome = resolveKeyPress(event, latest.current.bindings, phase);
      if (!outcome) return;
      if (outcome.kind === "run") {
        const { id } = outcome.binding;
        const action = latest.current.actions[id];
        if (!runKeyCommand(id)) {
          if (action) action();
          else if (outcome.binding.strokes.length === 1) return;
        }
      }
      event.preventDefault();
      if (phase === "capture") event.stopImmediatePropagation();
    };
    const capture = listen("capture");
    const bubble = listen("bubble");
    const cancel = () => useKeySequence.getState().reset();
    window.addEventListener("keydown", capture, true);
    window.addEventListener("keydown", bubble);
    window.addEventListener("blur", cancel);
    window.addEventListener("pointerdown", cancel, true);
    return () => {
      window.removeEventListener("keydown", capture, true);
      window.removeEventListener("keydown", bubble);
      window.removeEventListener("blur", cancel);
      window.removeEventListener("pointerdown", cancel, true);
      cancel();
    };
  }, []);
}
