import { useState } from "react";
import { apnsKeyId, isAppleTeamId } from "../../../../shared/apns";
import { useLoadedSettings, useUpdateSettings } from "../../../app/settings";
import { errorMessage } from "../../../components/FormDialog";
import { usePreferencesToast } from "../shared/use-preferences-toast";
import { DYNAMIC_ISLAND_LABELS as L } from "./labels";

export function useDynamicIsland() {
  const settings = useLoadedSettings();
  const { mutate, isPending } = useUpdateSettings();
  const toast = usePreferencesToast();
  const [keyFileDraft, setKeyFile] = useState<string | null>(null);
  const [teamIdDraft, setTeamId] = useState<string | null>(null);
  const keyFile = keyFileDraft ?? settings?.apnsKeyFile ?? "";
  const teamId = teamIdDraft ?? settings?.apnsTeamId ?? "";
  const problem = keyFile.trim() && !apnsKeyId(keyFile) ? L.badKeyFile : teamId.trim() && !isAppleTeamId(teamId) ? L.badTeamId : null;
  const ready = Boolean(settings) && !isPending;
  const canSave = ready && apnsKeyId(keyFile) !== null && isAppleTeamId(teamId);

  const store = (apnsKeyFile: string, apnsTeamId: string) =>
    mutate(
      { apnsKeyFile, apnsTeamId },
      {
        onSuccess: () => {
          setKeyFile(null);
          setTeamId(null);
          toast(L.saved);
        },
        onError: (error) => toast(L.saveFailed(errorMessage(error)), true),
      },
    );

  return {
    keyFile,
    teamId,
    setKeyFile,
    setTeamId,
    problem,
    activeKeyId: settings && isAppleTeamId(settings.apnsTeamId) ? apnsKeyId(settings.apnsKeyFile) : null,
    ready,
    canSave,
    save: () => {
      if (canSave) store(keyFile.trim(), teamId.trim());
    },
    turnOff: () => store("", ""),
  };
}
