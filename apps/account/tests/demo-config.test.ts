import { afterEach, describe, expect, test } from "bun:test";
import { DEFAULT_ACCOUNT_URL } from "@tesseract/protocol";
import { loadConfig } from "../src/config";
import { seedDemoAccount } from "../src/demo";
import { RateLimiter } from "../src/rate-limit";
import { Store } from "../src/store";

const required = {
  ACCOUNT_HEADSCALE_URL: "http://headscale:8080/",
  ACCOUNT_HEADSCALE_API_KEY: "key",
  ACCOUNT_LOGIN_SERVER: "https://net.example.com",
};

describe("seedDemoAccount", () => {
  let store: Store;
  afterEach(() => store.close());

  test("is idempotent and follows password changes", async () => {
    store = new Store(":memory:");
    expect(await seedDemoAccount(store, null, null)).toBe("skipped");
    expect(await seedDemoAccount(store, "Review@Example.com", "review password 1")).toBe("created");
    expect(await seedDemoAccount(store, "review@example.com", "review password 1")).toBe("unchanged");
    expect(await seedDemoAccount(store, "review@example.com", "review password 2")).toBe("updated");
    const row = store.accountByEmail("review@example.com")!;
    expect(row.provider).toBe("password");
    expect(await Bun.password.verify("review password 2", row.password_hash!)).toBe(true);
    expect(store.db.query("SELECT count(*) AS n FROM accounts").get()).toEqual({ n: 1 });
    expect(row.is_demo).toBe(1);
  });

  test("flags an existing account with the demo email", async () => {
    store = new Store(":memory:");
    const row = store.createAccount({ email: "review@example.com", displayName: null, provider: "password", passwordHash: null, appleSub: null });
    expect(row.is_demo).toBe(0);
    expect(await seedDemoAccount(store, "review@example.com", "review password 1")).toBe("updated");
    expect(store.accountById(row.id)?.is_demo).toBe(1);
    expect(await seedDemoAccount(store, "review@example.com", "review password 1")).toBe("unchanged");
  });

  test("rejects a password shorter than the account minimum", async () => {
    store = new Store(":memory:");
    await expect(seedDemoAccount(store, "review@example.com", "short")).rejects.toThrow();
  });
});

describe("loadConfig", () => {
  test("defaults", () => {
    const config = loadConfig(required);
    expect(config.port).toBe(7800);
    expect(config.netDomain).toBe("tesseract.internal");
    expect(config.headscaleUrl).toBe("http://headscale:8080");
    expect(config.appleAudiences).toEqual([]);
    expect(config.trustProxy).toBe(false);
    expect(config.publicUrl).toBe(DEFAULT_ACCOUNT_URL);
    expect(config.publicUrlIsDefault).toBe(true);
    expect(config.signingKey).toBeNull();
    expect(config.signingKeyPath).toEndWith("/data/signing-key.pem");
    expect(config.accountLimit).toEqual({ max: 30, windowMs: 3_600_000 });
  });

  test("reads the signing key and public URL", () => {
    const config = loadConfig({
      ...required,
      ACCOUNT_DATA_DIR: "/var/lib/account",
      ACCOUNT_SIGNING_KEY: " pem ",
      ACCOUNT_PUBLIC_URL: "https://account.example.com/",
    });
    expect(config).toMatchObject({
      signingKey: "pem",
      signingKeyPath: "/var/lib/account/signing-key.pem",
      publicUrl: "https://account.example.com",
      publicUrlIsDefault: false,
    });
    expect(() => loadConfig({ ...required, ACCOUNT_PUBLIC_URL: "not a url" })).toThrow("ACCOUNT_PUBLIC_URL");
    expect(() => loadConfig({ ...required, ACCOUNT_PUBLIC_URL: "ftp://x.example" })).toThrow("ACCOUNT_PUBLIC_URL");
  });

  test("reads the environment", () => {
    const config = loadConfig({
      ...required,
      ACCOUNT_PORT: "9000",
      ACCOUNT_DATA_DIR: "/var/lib/account",
      ACCOUNT_NET_DOMAIN: "net.example",
      ACCOUNT_APPLE_AUDIENCES: "a.b, c.d ,",
    });
    expect(config).toMatchObject({ port: 9000, dbPath: "/var/lib/account/account.sqlite", netDomain: "net.example", appleAudiences: ["a.b", "c.d"] });
  });

  test("requires the Headscale settings", () => {
    expect(() => loadConfig({})).toThrow("ACCOUNT_HEADSCALE_URL is required");
    expect(() => loadConfig({ ...required, ACCOUNT_PORT: "abc" })).toThrow();
  });
});

describe("RateLimiter", () => {
  test("resets after the window", () => {
    let clock = 0;
    const limiter = new RateLimiter({ max: 2, windowMs: 1000 }, () => clock);
    expect([limiter.hit("ip"), limiter.hit("ip"), limiter.hit("ip")]).toEqual([0, 0, 1]);
    expect(limiter.hit("other")).toBe(0);
    clock = 1000;
    expect(limiter.hit("ip")).toBe(0);
  });
});
