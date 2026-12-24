import type { SttProvider } from "@tesseract/protocol";
import type { Icon } from "phosphor-react-native";

import type { Tone } from "@/lib/tone";

export type AppearancePreference = "system" | "light" | "dark";

export type ChoiceOption = { id: string; label: string; icon?: Icon };

export type ChoiceRow = { id: string; label: string; detail?: string; value?: string; icon?: Icon; selected: boolean; disabled?: boolean };

export type DetailItem = { id: string; label: string; value: string; monospace?: boolean; tone?: Tone };

/** What turns speech into text: the computer (`gemini`, `native`) or this device (`apple`). */
export type SpeechEngine = SttProvider | "apple";

/** `custom` is the app's own terminal, `system` the controller's terminal page. */
export type TerminalView = "custom" | "system";
