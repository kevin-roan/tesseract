import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runCli, tempSandbox, testContext, type Sandbox } from "../testing";
import { serverOptions } from "./server";

const core = vi.hoisted(() => ({
  writeStack: vi.fn(),
  runBuild: vi.fn(),
  composeStatus: vi.fn(),
  composeDown: vi.fn(),
  readPairing: vi.fn(),
  tailscaleVolumeExists: vi.fn(async () => false),
}));

vi.mock("../../src/core/sandbox", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../src/core/sandbox")>()),
  ...core,
  savedChoices: async (_context: unknown, base: unknown) => base,
}));

vi.mock("../../src/core/docker", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../src/core/docker")>()),
  probeDocker: vi.fn(async () => {
    throw new Error("no docker in tests");
  }),
}));

vi.mock("../server/plan", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../server/plan")>()),
  resolveTailscale: () => tools.tailscale,
}));

const tools = vi.hoisted(() => ({ tailscale: null as string | null }));

let sandbox: Sandbox;

beforeEach(() => {
  sandbox = tempSandbox({ PATH: "", TS_AUTHKEY: "tskey-auth-env", TS_TAILNET_DOMAIN: "example.ts.net" });
  Object.values(core).forEach((mock) => mock.mockClear());
});

afterEach(() => {
  tools.tailscale = null;
  vi.unstubAllGlobals();
  sandbox.cleanup();
});

describe("serverOptions", () => {
  it("reads flags first and falls back to the environment", () => {
    const options = serverOptions(
      testContext(sandbox, { values: new Map([["authkey", "tskey-flag"], ["with", "none"]]), flags: new Set(["build", "no-host-shell"]) }),
    );
    expect(options).toMatchObject({
      mode: "tailscale",
      authKey: "tskey-flag",
      tailnetDomain: "example.ts.net",
      components: [],
      build: true,
      hostShell: false,
      httpsPort: 8443,
    });
  });

  it("asks for a sandbox with --sandbox or any sandbox option", () => {
    const wants = (input: Parameters<typeof testContext>[1]) => serverOptions(testContext(sandbox, input)).sandbox;
    expect(wants({})).toBe(false);
    expect(wants({ flags: new Set(["sandbox"]) })).toBe(true);
    expect(wants({ flags: new Set(["build"]) })).toBe(true);
    expect(wants({ values: new Map([["mode", "local"]]) })).toBe(true);
    expect(() => serverOptions(testContext(sandbox, { values: new Map([["direct-https-port", "8443"]]) }))).toThrow(/--direct-https-port/);
  });

  it("rejects bad modes and ports", () => {
    expect(() => serverOptions(testContext(sandbox, { values: new Map([["mode", "public"]]) }))).toThrow(/unknown mode public/);
    expect(() => serverOptions(testContext(sandbox, { values: new Map([["host-https-port", "70000"]]) }))).toThrow(/--host-https-port/);
  });

  it("accepts --ios only on macOS", () => {
    expect(() => serverOptions(testContext(sandbox, { flags: new Set(["ios"]) }))).toThrow(/--ios needs macOS/);
    const runtime = { ...sandbox.runtime, platform: "darwin" as const };
    expect(serverOptions(testContext(sandbox, { flags: new Set(["ios"]), runtime })).ios).toBe(true);
    expect(serverOptions(testContext(sandbox)).ios).toBe(false);
  });
});

describe("tesseract server", () => {
  it("prints the plan without changing anything on --dry-run", async () => {
    const result = await runCli(sandbox, ["server", "install", "--dry-run", "--with", "none", "--claude-token", "sk-ant-oat-1"]);
    expect(result.code).toBe(0);
    const out = result.out.join("\n");
    expect(out).toContain("Dry run: nothing was changed.");
    expect(out).toContain("TESSERACT_MODE=tailscale");
    expect(out).toContain("TS_TAILNET_DOMAIN=example.ts.net");
    expect(out).toContain("TS_AUTHKEY=…");
    expect(out).toContain("CLAUDE_CODE_OAUTH_TOKEN=…");
    expect(out).not.toContain("sk-ant-oat-1");
    expect(out).not.toContain("tskey-auth-env");
    expect(out).toContain("WITH_ANDROID=false");
    expect(out).toContain("tesseract-host-shell.service");
    expect(out).toContain("The tailscale command was not found");
    expect(core.writeStack).not.toHaveBeenCalled();
    expect(core.runBuild).not.toHaveBeenCalled();
  });

  it("plans direct access without a sandbox by default", async () => {
    const result = await runCli(sandbox, ["server", "install", "--dry-run"]);
    const out = result.out.join("\n");
    expect(result.code).toBe(0);
    expect(out).toContain("Sandbox: skipped");
    expect(out).toContain("tesseract-direct.service");
    expect(out).toContain("host workspace serve --bind");
    expect(out).toContain("--https=8444");
    expect(out).not.toContain("TESSERACT_MODE");
    const failed = await runCli(sandbox, ["server", "install"]);
    expect(failed.err[0]).toContain("tailscale command was not found");
    expect(core.composeDown).not.toHaveBeenCalled();
  });

  it("skips the host shell with --no-host-shell", async () => {
    const result = await runCli(sandbox, ["server", "install", "--dry-run", "--no-host-shell"]);
    expect(result.out).toContain("Host shell: skipped (--no-host-shell)");
  });

  it("plans the tailscale volume reset with --reset-tailscale", async () => {
    core.tailscaleVolumeExists.mockResolvedValueOnce(true);
    const result = await runCli(sandbox, ["server", "install", "--dry-run", "--reset-tailscale"]);
    expect(result.code).toBe(0);
    expect(result.out.join("\n")).toContain("Removing tesseract-tailscale so the sandbox logs in with the new key");
  });

  it("refuses --reset-tailscale without a key or outside tailscale mode", async () => {
    const noKey = await runCli(sandbox, ["server", "install", "--dry-run", "--reset-tailscale", "--authkey", ""]);
    expect(noKey.code).toBe(64);
    expect(noKey.err.join("\n")).toContain("--reset-tailscale needs a new auth key");
    const local = await runCli(sandbox, ["server", "install", "--dry-run", "--reset-tailscale", "--mode", "local"]);
    expect(local.code).toBe(64);
    expect(local.err.join("\n")).toContain("--reset-tailscale only applies to --mode tailscale");
  });

  it("refuses to install without Docker", async () => {
    const result = await runCli(sandbox, ["server", "install", "--sandbox", "--no-host-shell"]);
    expect(result.code).toBe(1);
    expect(result.err[0]).toMatch(/^tesseract: Docker is not ready/);
    expect(core.writeStack).not.toHaveBeenCalled();
  });

  describe("with a running direct controller", () => {
    const script = (name: string, body: string) => {
      const file = join(mkdtempSync(join(tmpdir(), "tesseract-test-server-")), name);
      writeFileSync(file, `#!/bin/sh\n${body}\n`, { mode: 0o755 });
      return file;
    };
    const pairing = { link: "tesseract://pair?url=http%3A%2F%2F127.0.0.1%3A7702&token=tok", url: "http://127.0.0.1:7702", localUrl: "http://127.0.0.1:7702", name: "box" };
    let calls = "";


    const prepare = (agentRuns: number) => {
      tools.tailscale = script("tailscale", 'if [ "$1" = ip ]; then echo 100.64.0.9; else exit 1; fi');
      calls = `${tools.tailscale}.calls`;
      const controller = script("tesseract-controller", `echo "$*" >> '${calls}'\ncase "$*" in *"workspace pair"*) echo '${JSON.stringify(pairing)}' ;; *) exit 1 ;; esac`);
      const path = script("systemctl", `echo "systemctl $*" >> '${calls}'\n[ ! -e '${calls}.fail' ] || exit 1`).replace(/\/systemctl$/, "");
      sandbox.cleanup();
      sandbox = tempSandbox({ PATH: `${path}:/usr/bin:/bin`, TESSERACT_CONTROLLER_COMMAND: controller });
      const counts = { runningProcesses: 0, activeBuilds: 0, terminals: 0, agentRuns };
      vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ok: true, counts }))));
    };

    it("refuses to end active runs", async () => {
      prepare(1);
      const result = await runCli(sandbox, ["server", "install"]);
      expect(result.code).toBe(1);
      expect(result.err.join("\n")).toContain("add --force");
      const log = readFileSync(calls, "utf8");
      expect(log).not.toContain("workspace stop");
      expect(log).not.toContain("systemctl");
    });

    const stateFile = () => join(sandbox.runtime.userDataDir, "server.json");
    it("records the service before starting it, so a failed start can be uninstalled", async () => {
      prepare(0);
      writeFileSync(`${calls}.fail`, "");
      const result = await runCli(sandbox, ["server", "install", "--no-host-shell"]);
      expect(result.code).toBe(1);
      expect(JSON.parse(readFileSync(stateFile(), "utf8")).direct).toMatchObject({ bind: "100.64.0.9" });
    });

    it("uninstalls the direct unit without state, but not while busy", async () => {
      prepare(1);
      const refused = await runCli(sandbox, ["server", "uninstall"]);
      expect(refused.code).toBe(1);
      expect(refused.err.join("\n")).toContain("--force");
      expect(readFileSync(calls, "utf8")).not.toContain("systemctl");
      expect((await runCli(sandbox, ["server", "uninstall", "--force"])).code).toBe(0);
      expect(readFileSync(calls, "utf8")).toContain("disable --now tesseract-direct.service");
    });

    it("prints the sandbox's own pairing under Sandbox while direct access is the connection", async () => {
      prepare(0);
      mkdirSync(dirname(sandbox.configFile), { recursive: true });
      const direct = { url: pairing.url, token: "direct-token" };
      writeFileSync(sandbox.configFile, JSON.stringify({ ...direct, machines: [{ ...direct, local: true, direct: true }] }));
      const env = (await sandbox.runtime.sandboxContext()).envFile;
      mkdirSync(dirname(env), { recursive: true });
      writeFileSync(env, "TESSERACT_MODE=local\n");
      core.readPairing.mockResolvedValue({ link: "tesseract://pair?box", url: "http://127.0.0.1:7700", name: "box", local: true });
      const result = await runCli(sandbox, ["server", "pair", "--no-qr", "--json"]);
      expect(JSON.parse(result.out.join("\n"))).toMatchObject({ sandbox: { link: "tesseract://pair?box" }, direct: { url: pairing.url } });
      core.readPairing.mockRejectedValue(new Error("no sandbox"));
      expect(JSON.parse((await runCli(sandbox, ["server", "pair", "--no-qr", "--json"])).out.join("\n")).sandbox).toBeNull();
    });

    it("replaces it with --force or when idle", async () => {
      for (const [runs, flags] of [[1, ["--force"]], [0, []]] as const) {
        prepare(runs);
        const result = await runCli(sandbox, ["server", "install", "--no-host-shell", ...flags]);
        expect(result.err.join("\n")).not.toContain("add --force");
        expect(readFileSync(calls, "utf8")).toContain("workspace stop");
        const log = readFileSync(calls, "utf8");
        expect(log).toContain("restart tesseract-direct.service");
        expect(log.indexOf("enable tesseract-direct.service")).toBeLessThan(log.indexOf("workspace stop"));
        expect(log.indexOf("workspace stop")).toBeLessThan(log.indexOf("restart tesseract-direct.service"));
      }
    });
  });

  it("guards empty arrays in scripts that run on bash 3.2", () => {
    const text = readFileSync(join(import.meta.dirname, "../../../../infra/scripts/deploy-mac"), "utf8");
    expect(text.replace(/\$\{install_args\[@\]\+"\$\{install_args\[@\]\}"\}/g, "")).not.toContain('"${install_args[@]}"');
  });

  it("rejects unknown subcommands", async () => {
    const result = await runCli(sandbox, ["server", "deploy"]);
    expect(result.code).toBe(64);
    expect(result.err[0]).toBe("tesseract: tesseract server: unknown subcommand: deploy");
  });
});
