import { describe, expect, it } from "vitest";
import type { SetupChoices } from "../../shared/contracts/sandbox";
import { accountEnv, accountEnvFromValues, choicesFromEnv, choicesToEnv, defaultChoices, defaultMode, validateChoices } from "./choices";
import { parseEnvFile, serializeEnv } from "./env-file";
import { readyReport } from "./test-support";

const GIB = 1024 ** 3;
const host = { cpus: 16, memBytes: 32 * GIB, timeZone: "Europe/Paris", homeDir: "/home/u" };

function choices(overrides: Partial<SetupChoices> = {}): SetupChoices {
  return { ...defaultChoices(host, null), ...overrides };
}

describe("defaultMode", () => {
  it("uses the sandbox's own Tailscale sidecar unless this computer runs Tailscale", () => {
    expect(defaultMode("")).toBe("tailscale");
    expect(defaultMode("100.64.0.9")).toBe("local");
  });
});

describe("defaultChoices", () => {
  it("uses local mode, every component and compose defaults", () => {
    const value = defaultChoices(host, null);
    expect(value).toMatchObject({
      mode: "local",
      components: ["android", "flutter", "mono", "whisper"],
      whisperModels: ["base", "small"],
      cpus: 4,
      memoryGb: 8,
      timeZone: "Europe/Paris",
      project: "tesseract",
      image: "tesseract/sandbox:latest",
      controllerPort: 7700,
      vncPort: 5901,
      hostClaudeDir: "/home/u/.claude",
      dind: false,
    });
  });

  it("clamps CPUs and memory to the engine", () => {
    const report = readyReport({ server: { ...readyReport().server!, ncpu: 2, memBytes: 6 * GIB } });
    expect(defaultChoices(host, report)).toMatchObject({ cpus: 2, memoryGb: 4 });
    expect(defaultChoices({ ...host, memBytes: 2 * GIB }, null).memoryGb).toBe(2);
  });
});

describe("validateChoices", () => {
  const fields = (value: SetupChoices, context = {}) => validateChoices(value, context).map((issue) => issue.field);

  it("accepts the defaults", () => {
    expect(validateChoices(choices(), { maxCpus: 16, memBytes: 32 * GIB })).toEqual([]);
  });

  it("checks names, ports and resources", () => {
    expect(fields(choices({ project: "The One" }))).toContain("project");
    expect(fields(choices({ image: "Not An Image" }))).toContain("image");
    expect(fields(choices({ controllerPort: 70000 }))).toContain("controllerPort");
    expect(fields(choices({ vncPort: 7700 }))).toContain("vncPort");
    expect(fields(choices({ cpus: 9 }), { maxCpus: 8 })).toContain("cpus");
    expect(fields(choices({ memoryGb: 1 }))).toContain("memoryGb");
    expect(fields(choices({ memoryGb: 64 }), { memBytes: 32 * GIB })).toContain("memoryGb");
    expect(fields(choices({ components: ["whisper"], whisperModels: [] }))).toEqual(["whisperModels"]);
    expect(fields(choices({ hostClaudeDir: "relative/.claude" }))).toContain("hostClaudeDir");
  });

  it("needs neither an auth key nor a domain in tailscale mode (browser login), but checks what is typed", () => {
    expect(fields(choices({ mode: "tailscale", tailnetDomain: "", tsAuthKey: "" }))).toEqual([]);
    expect(fields(choices({ mode: "tailscale", tailnetDomain: "Not A Domain", hostname: "Bad_Host" }))).toEqual(["tailnetDomain", "hostname"]);
    expect(fields(choices({ mode: "tailscale", tailnetDomain: "tail1234.ts.net", tsAuthKey: "tskey-auth-1" }))).toEqual([]);
  });

  it("asks the sidecar for its LocalAPI and a loopback port in tailscale mode only", () => {
    const tailscale = choicesToEnv(choices({ mode: "tailscale" }), { uid: 1, gid: 1 }, { token: "t" });
    expect(tailscale.TESSERACT_TAILSCALE_LOCALAPI).toBe("1");
    expect(tailscale.TESSERACT_TAILSCALE_PUBLISH).toBe("1");
    const local = choicesToEnv(choices({ mode: "local" }), { uid: 1, gid: 1 }, { token: "t" });
    expect(local.TESSERACT_TAILSCALE_LOCALAPI).toBeUndefined();
    expect(local.TESSERACT_TAILSCALE_PUBLISH).toBeUndefined();
  });

  it("tesseract-net needs a valid hostname and a signed-in account, but no tailscale fields", () => {
    const net = choices({ mode: "tesseract-net", tailnetDomain: "" });
    expect(fields(net)).toEqual([]);
    expect(fields(net, { accountSignedIn: true })).toEqual([]);
    expect(validateChoices(net, { accountSignedIn: false })).toEqual([{ field: "mode", message: expect.stringMatching(/Sign in/) }]);
    expect(fields(choices({ mode: "tesseract-net", hostname: "Bad_Host" }), { accountSignedIn: true })).toEqual(["hostname"]);
  });

  it("refuses wildcard and invalid bind addresses", () => {
    const issues = (bindAddr: string) => validateChoices(choices({ mode: "host-tailscale", bindAddr }));
    expect(issues("100.64.0.1")).toEqual([]);
    expect(issues("")[0]?.field).toBe("bindAddr");
    expect(issues("0.0.0.0")[0]?.message).toMatch(/every host interface/);
    expect(issues("010.1.1.1")[0]?.message).toMatch(/not an IPv4 address/);
    expect(issues("0.1.2.3")[0]?.message).toMatch(/not an IPv4 address/);
  });
});

describe("env mapping", () => {
  it("writes the spec's keys, binds local mode to 127.0.0.1 and orders whisper models", () => {
    const env = choicesToEnv(
      choices({ components: ["android", "whisper"], whisperModels: ["small", "base"], memoryGb: 6 }),
      { uid: 1000, gid: 1001 },
      { token: "tok" },
    );
    expect(env).toMatchObject({
      TESSERACT_MODE: "local",
      TESSERACT_BIND_ADDR: "127.0.0.1",
      TESSERACT_DIND: "",
      TS_AUTHKEY: "",
      WITH_ANDROID: "true",
      WITH_FLUTTER: "false",
      WITH_MONO: "false",
      WITH_WHISPER: "true",
      WHISPER_MODELS: "base small",
      SANDBOX_MEMORY: "6g",
      DEV_GID: "1001",
      TESSERACT_TOKEN: "tok",
    });
  });

  it("round-trips through the env file", () => {
    const original = choices({
      mode: "tailscale",
      tsAuthKey: "tskey-auth-1",
      tailnetDomain: "tail1.ts.net",
      hostname: "box",
      components: ["flutter", "mono"],
      cpus: 3,
      memoryGb: 5,
      dind: true,
      hostClaudeDir: "/home/u/my claude",
    });
    const text = serializeEnv(choicesToEnv(original, { uid: 1, gid: 1 }, { token: "t" }));
    expect(choicesFromEnv(parseEnvFile(text), choices())).toEqual(original);
  });

  it("writes tesseract-net's login server and domain from the last key, and no tailscale domain", () => {
    const net = choices({ mode: "tesseract-net", tailnetDomain: "tail1.ts.net", tsAuthKey: "typed" });
    const env = choicesToEnv(net, { uid: 1, gid: 1 }, { token: "t", tsAuthKey: "hskey-saved", loginServer: "https://net.example", netDomain: "u.example" });
    expect(env).toMatchObject({
      TESSERACT_MODE: "tesseract-net",
      TS_AUTHKEY: "hskey-saved",
      TS_TAILNET_DOMAIN: "",
      TESSERACT_LOGIN_SERVER: "https://net.example",
      TESSERACT_NET_DOMAIN: "u.example",
      TESSERACT_BIND_ADDR: "",
    });
    const fresh = choicesToEnv(net, { uid: 1, gid: 1 }, { token: "t" });
    expect(fresh).toMatchObject({ TS_AUTHKEY: "", TESSERACT_LOGIN_SERVER: "", TESSERACT_NET_DOMAIN: "tesseract.internal" });
    expect(choicesToEnv(choices(), { uid: 1, gid: 1 }, { token: "t", loginServer: "x" }).TESSERACT_LOGIN_SERVER).toBeUndefined();
    const text = serializeEnv(fresh);
    expect(choicesFromEnv(parseEnvFile(text), choices()).mode).toBe("tesseract-net");
  });

  it("writes the account claim env in tesseract-net mode only, with the keys as JSON that round-trips", () => {
    const keys = { keys: [{ kid: "0123456789abcdef", alg: "EdDSA", publicKey: "A".repeat(43) }] };
    const account = accountEnv({ accountId: "acc1", accountUrl: "https://account.example", keys });
    const net = choicesToEnv(choices({ mode: "tesseract-net" }), { uid: 1, gid: 1 }, { token: "t", account });
    expect(net).toMatchObject({ TESSERACT_ACCOUNT_ID: "acc1", TESSERACT_ACCOUNT_URL: "https://account.example", TESSERACT_ACCOUNT_KEYS: JSON.stringify(keys) });
    const values = parseEnvFile(serializeEnv(net));
    expect(JSON.parse(values.TESSERACT_ACCOUNT_KEYS!)).toEqual(keys);
    expect(accountEnvFromValues(values)).toEqual(account);
    expect(accountEnv({ accountId: "a", accountUrl: "u", keys: null }).keys).toBe("");
    expect(accountEnvFromValues({ TESSERACT_ACCOUNT_ID: "" })).toBeNull();
    expect(choicesToEnv(choices({ mode: "tesseract-net" }), { uid: 1, gid: 1 }, { token: "t" })).toMatchObject({ TESSERACT_ACCOUNT_ID: "", TESSERACT_ACCOUNT_KEYS: "" });
    expect(choicesToEnv(choices({ mode: "local" }), { uid: 1, gid: 1 }, { token: "t", account }).TESSERACT_ACCOUNT_ID).toBeUndefined();
  });

  it("keeps a saved auth key when the form leaves it empty", () => {
    const env = choicesToEnv(choices({ mode: "tailscale", tailnetDomain: "a.ts.net" }), { uid: 1, gid: 1 }, { token: "t", tsAuthKey: "tskey-old" });
    expect(env.TS_AUTHKEY).toBe("tskey-old");
  });
});
