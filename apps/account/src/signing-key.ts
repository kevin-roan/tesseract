import { chmodSync, existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { generateClaimSigningKey, importClaimSigningKey, type ClaimSigningKey } from "@tesseract/protocol";

export type SigningKeySource = "env" | "file" | "generated";

export type LoadedSigningKey = ClaimSigningKey & { source: SigningKeySource };

/**
 * The Ed25519 key that signs claim assertions: `ACCOUNT_SIGNING_KEY` when set, else the PEM at `path`,
 * else a fresh key written to `path` with mode 0600.
 */
export async function loadSigningKey(envKey: string | null, path: string): Promise<LoadedSigningKey> {
  if (envKey) return { ...(await importClaimSigningKey(envKey)), source: "env" };
  if (existsSync(path)) {
    if ((statSync(path).mode & 0o077) !== 0) chmodSync(path, 0o600);
    return { ...(await importClaimSigningKey(readFileSync(path, "utf8"))), source: "file" };
  }
  const generated = await generateClaimSigningKey();
  try {
    writeFileSync(path, generated.pkcs8Pem, { mode: 0o600, flag: "wx" });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    return { ...(await importClaimSigningKey(readFileSync(path, "utf8"))), source: "file" };
  }
  const { privateKey, publicKey, kid } = generated;
  return { privateKey, publicKey, kid, source: "generated" };
}
