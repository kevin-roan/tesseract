import { useIsPresent } from "motion/react";
import type { RefObject } from "react";
import { useKeyCommands } from "../../../app/shortcuts/command-bus";
import { useKeyContext } from "../../../app/shortcuts/context";

/** Keyboard commands of a new chat, which only has its message box. */
export function useNewChatCommands(input: RefObject<HTMLTextAreaElement | null>): void {
  const present = useIsPresent();
  useKeyContext("chatOpen", present);
  useKeyCommands({ chatFocusComposer: () => input.current?.focus() }, present);
}
