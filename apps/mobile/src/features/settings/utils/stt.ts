import { STT_PROFILES, type SttProfile, type SttProvider, type SttStatus } from "@tesseract/protocol";

import type { ChoiceRow, SpeechEngine } from "../types";
import { DEFAULT_STT_PROVIDER, SETTINGS_COPY, SPEECH_ENGINES, STT_PROFILE_LABELS, STT_PROVIDER_ICONS } from "./constants";

export const isSpeechEngine = (value: unknown): value is SpeechEngine =>
  (SPEECH_ENGINES as readonly unknown[]).includes(value);

/** The engine the computer uses; Apple dictation never leaves the device, so it maps to the default. */
export const transcriptionProvider = (engine: SpeechEngine): SttProvider =>
  engine === "apple" ? DEFAULT_STT_PROVIDER : engine;

export const isSttProfile = (value: unknown): value is SttProfile =>
  (STT_PROFILES as readonly unknown[]).includes(value);

export function sttProviderRows(selected: SpeechEngine, status: SttStatus | undefined, dictation = false): ChoiceRow[] {
  const gemini = status?.gemini;
  return [
    {
      id: "gemini",
      label: SETTINGS_COPY.sttProviderLabels.gemini,
      detail: gemini ? SETTINGS_COPY.geminiDetail(gemini.model) : undefined,
      value: gemini && !gemini.configured ? SETTINGS_COPY.geminiNoKey : undefined,
      icon: STT_PROVIDER_ICONS.gemini,
      selected: selected === "gemini",
    },
    {
      id: "native",
      label: SETTINGS_COPY.sttProviderLabels.native,
      detail: SETTINGS_COPY.nativeDetail,
      icon: STT_PROVIDER_ICONS.native,
      selected: selected === "native",
    },
    ...(dictation
      ? [
          {
            id: "apple",
            label: SETTINGS_COPY.sttProviderLabels.apple,
            detail: SETTINGS_COPY.appleDetail,
            icon: STT_PROVIDER_ICONS.apple,
            selected: selected === "apple",
          },
        ]
      : []),
  ];
}

export const geminiUnavailable = (selected: SpeechEngine, status: SttStatus | undefined): boolean =>
  selected === "gemini" && status !== undefined && !status.gemini.configured;

export const geminiKeyHint = (status: SttStatus): string =>
  SETTINGS_COPY.geminiKeyHint[status.gemini.source ?? "none"];

export function sttProfileRows(status: SttStatus, pending: SttProfile | null): ChoiceRow[] {
  return status.profiles.map((profile) => ({
    id: profile.id,
    label: STT_PROFILE_LABELS[profile.id],
    detail: profile.model ? SETTINGS_COPY.profileDetail(profile.model, profile.threads) : SETTINGS_COPY.profileOff,
    value:
      profile.id === pending ? SETTINGS_COPY.saving : profile.available ? undefined : SETTINGS_COPY.profileMissing,
    selected: profile.id === status.profile,
    disabled: !profile.available || pending !== null,
  }));
}
