import type { ProviderSettings } from "@tesseract/protocol";
import { useCallback, useMemo } from "react";
import { useScopedClient } from "../../../app/data";
import { usePreferencesRoute } from "../../../app/navigation";
import { runtime } from "../../../app/runtime";
import { ipc } from "../../../lib/ipc";
import { useProviders } from "../../providers";
import { PROVIDERS_SECTION } from "../constants";
import { legacyProviderSettings } from "../providers";
import { useOpencodeModels } from "./use-opencode-models";

export interface AgentProviders {
  /** The controller's providers, or plain Claude and OpenCode while it has not sent any. */
  settings: ProviderSettings;
  /** `settings` are the controller's own. */
  known: boolean;
  loading: boolean;
  /** Opens the provider settings; null when they are not this controller's or it has none. */
  manage: (() => void) | null;
}

/** Only the main window has the settings dialog. */
function useOpenProviderSettings(): () => void {
  const { openPreferences } = usePreferencesRoute();
  return useCallback(() => {
    if (runtime.windowKind === "main") openPreferences(PROVIDERS_SECTION);
    else void ipc.window.openMain().catch(() => undefined);
  }, [openPreferences]);
}

/** The providers of the controller in scope: a host chat gets the host's. */
export function useAgentProviders(): AgentProviders {
  const { settings, isLoading } = useProviders();
  const known = settings !== undefined;
  const opencode = useOpencodeModels(!known && !isLoading);
  const legacy = useMemo(() => legacyProviderSettings(opencode), [opencode]);
  const scoped = useScopedClient() !== null;
  const open = useOpenProviderSettings();
  return { settings: settings ?? legacy, known, loading: isLoading, manage: known && !scoped ? open : null };
}
