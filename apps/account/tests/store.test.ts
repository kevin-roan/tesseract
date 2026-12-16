import { afterEach, describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { generateClaimSigningKey, signClaimAssertion, createClaimAssertionPayload, verifyClaimAssertion, accountKeyFromPublicKey } from "@tesseract/protocol";
import { MIGRATIONS, SCHEMA_VERSION, Store } from "../src/store";
import { loadSigningKey } from "../src/signing-key";

let dir: string;

afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
});

function tempDir(): string {
  dir = mkdtempSync(join(tmpdir(), "tesseract-account-"));
  return dir;
}

function userVersion(db: Database): number {
  return db.query<{ user_version: number }, []>("PRAGMA user_version").get()!.user_version;
}

describe("migrations", () => {
  test("a new database lands on the latest version", () => {
    const store = new Store(":memory:");
    expect(userVersion(store.db)).toBe(SCHEMA_VERSION);
    expect(SCHEMA_VERSION).toBe(2);
    store.close();
  });

  for (const startVersion of [0, 1]) {
    test(`upgrades a v1 database (user_version ${startVersion}) and keeps its rows`, () => {
      const path = join(tempDir(), "account.sqlite");
      const old = new Database(path, { create: true });
      old.exec(MIGRATIONS[0]!);
      old.exec(`PRAGMA user_version = ${startVersion}`);
      old
        .query(
          "INSERT INTO accounts (id, email, display_name, provider, password_hash, apple_sub, headscale_user_id, created_at) VALUES ('a1', 'old@example.com', NULL, 'password', 'h', NULL, NULL, '2026-01-01T00:00:00.000Z')",
        )
        .run();
      old.query("INSERT INTO sessions (token_hash, account_id, expires_at, created_at) VALUES ('t', 'a1', 1, 1)").run();
      old.close();

      const store = new Store(path);
      expect(userVersion(store.db)).toBe(SCHEMA_VERSION);
      expect(store.accountById("a1")).toMatchObject({ email: "old@example.com", is_demo: 0 });
      store.setDemo("a1", true);
      expect(store.accountById("a1")?.is_demo).toBe(1);
      store.close();

      const reopened = new Store(path);
      expect(reopened.accountById("a1")?.is_demo).toBe(1);
      reopened.close();
    });
  }

  test("refuses a database from a newer build", () => {
    const path = join(tempDir(), "account.sqlite");
    const future = new Database(path, { create: true });
    future.exec(`PRAGMA user_version = ${SCHEMA_VERSION + 1}`);
    future.close();
    expect(() => new Store(path)).toThrow("newer than this build");
  });
});

describe("loadSigningKey", () => {
  test("generates once into the data dir with mode 0600, then reloads the same key", async () => {
    const path = join(tempDir(), "signing-key.pem");
    const first = await loadSigningKey(null, path);
    expect(first.source).toBe("generated");
    expect(statSync(path).mode & 0o777).toBe(0o600);
    const second = await loadSigningKey(null, path);
    expect(second.source).toBe("file");
    expect(second.kid).toBe(first.kid);
    expect(second.publicKey).toEqual(first.publicKey);
  });

  test("tightens a key file readable by others", async () => {
    const path = join(tempDir(), "signing-key.pem");
    const generated = await generateClaimSigningKey();
    writeFileSync(path, generated.pkcs8Pem, { mode: 0o644 });
    const loaded = await loadSigningKey(null, path);
    expect(loaded.kid).toBe(generated.kid);
    expect(statSync(path).mode & 0o777).toBe(0o600);
  });

  test("prefers ACCOUNT_SIGNING_KEY as PEM or bare base64, and signs verifiable assertions", async () => {
    const path = join(tempDir(), "signing-key.pem");
    const generated = await generateClaimSigningKey();
    const base64 = generated.pkcs8Pem.replace(/-----[A-Z ]+-----|\s/g, "");
    for (const value of [generated.pkcs8Pem, base64]) {
      const loaded = await loadSigningKey(value, path);
      expect(loaded.source).toBe("env");
      expect(loaded.kid).toBe(generated.kid);
      const payload = createClaimAssertionPayload({ iss: "https://a.test", sub: "acct", aud: "box", svc: "sandbox", cnm: "phone" });
      const token = await signClaimAssertion(loaded.privateKey, loaded.kid, payload);
      const result = await verifyClaimAssertion(token, { keys: [await accountKeyFromPublicKey(generated.publicKey)] }, { iss: "https://a.test", sub: "acct", aud: "box", svc: "sandbox" });
      expect(result.ok).toBe(true);
    }
    expect(() => statSync(path)).toThrow();
  });

  test("rejects an invalid ACCOUNT_SIGNING_KEY", async () => {
    await expect(loadSigningKey("not a key", join(tempDir(), "k.pem"))).rejects.toThrow();
  });
});
