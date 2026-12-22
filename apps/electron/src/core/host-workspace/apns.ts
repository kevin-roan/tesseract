import { existsSync } from "node:fs";
import { isAbsolute } from "node:path";
import type { AppSettings } from "../../shared/contracts/app";
import { apnsKeyId, isAppleTeamId } from "../../shared/apns";

/**
 * The controller's Live Activity push settings. All or nothing: it refuses to start with only some of them, and a
 * missing key file must not take the controller down. Values already in the environment win.
 */
export function apnsEnv(
  { apnsKeyFile, apnsTeamId }: Pick<AppSettings, "apnsKeyFile" | "apnsTeamId">,
  env: NodeJS.ProcessEnv = process.env,
  exists: (path: string) => boolean = existsSync,
): Record<string, string> {
  const keyFile = apnsKeyFile.trim();
  const keyId = apnsKeyId(keyFile);
  if (env.TESSERACT_APNS_KEY_FILE || keyId === null || !isAppleTeamId(apnsTeamId) || !isAbsolute(keyFile) || !exists(keyFile)) return {};
  return { TESSERACT_APNS_KEY_FILE: keyFile, TESSERACT_APNS_KEY_ID: keyId, TESSERACT_APNS_TEAM_ID: apnsTeamId.trim() };
}
