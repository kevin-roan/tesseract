const KEY_FILE_PATTERN = /(?:^|[\\/])AuthKey_([A-Z0-9]{10})\.p8$/;
const TEAM_ID_PATTERN = /^[A-Z0-9]{10}$/;

/** Apple names the download `AuthKey_<Key ID>.p8`, so the id does not have to be typed. */
export const apnsKeyId = (keyFile: string): string | null => KEY_FILE_PATTERN.exec(keyFile.trim())?.[1] ?? null;

export const isAppleTeamId = (teamId: string): boolean => TEAM_ID_PATTERN.test(teamId.trim());
