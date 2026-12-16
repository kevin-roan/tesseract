import { describe, expect, it } from "vitest";
import type { FileProbe } from "../../src/core/host";
import type { SetupChoices } from "../../src/shared/contracts/sandbox";
import {
  controllerCommand,
  imageMode,
  installChoices,
  launchdPlist,
  nextServerState,
  parseServerState,
  planHostService,
  resolveTailscale,
  hostShellBind,
  serveEntry,
  serviceEnv,
  systemdUnit,
  tailscaleServeArgs,
  tailscaleServeOffArgs,
  type ServerOptions,
} from "./plan";

function files(executables: string[]): FileProbe {
  return { isFile: (path) => executables.includes(path), isExecutable: (path) => executables.includes(path) };
}

const OPTIONS: ServerOptions = {
  sandbox: true,
  mode: "tailscale",
  hostname: null,
  tailnetDomain: "example.ts.net",
  authKey: "tskey-auth-1",
  components: null,
  image: null,
  build: false,
  claudeToken: null,
  hostShell: true,
  ios: false,
  httpsPort: 8443,
  directHttpsPort: 8444,
  resetTailscale: false,
  force: false,
  dryRun: false,
};

const BASE = {
  mode: "local",
  tsAuthKey: "",
  tailnetDomain: "",
  hostname: "tesseract-sandbox",
  bindAddr: "",
  components: ["android", "flutter", "mono", "whisper"],
  image: "tesseract/sandbox:latest",
} as unknown as SetupChoices;

describe("hostShellBind", () => {
  it("uses loopback behind serve on macOS and the tailnet IP elsewhere", () => {
    expect(hostShellBind("darwin", "100.72.32.55")).toBe("127.0.0.1");
    expect(hostShellBind("linux", "100.72.32.55")).toBe("100.72.32.55");
  });
});

describe("resolveTailscale", () => {
  it("prefers the macOS app bundle, then PATH and Homebrew", () => {
    const app = "/Applications/Tailscale.app/Contents/MacOS/Tailscale";
    expect(resolveTailscale({ PATH: "/usr/local/bin" }, "darwin", files([app, "/usr/local/bin/tailscale"]))).toBe(app);
    expect(resolveTailscale({ PATH: "/usr/bin:/opt/bin" }, "darwin", files(["/opt/bin/tailscale"]))).toBe("/opt/bin/tailscale");
    expect(resolveTailscale({ PATH: "/usr/bin" }, "darwin", files([app, "/opt/homebrew/bin/tailscale"]))).toBe(app);
    expect(resolveTailscale({ PATH: "/usr/bin" }, "darwin", files(["/opt/homebrew/bin/tailscale"]))).toBe("/opt/homebrew/bin/tailscale");
    expect(resolveTailscale({ PATH: "" }, "darwin", files([]))).toBeNull();
  });

  it("does not look in the macOS app bundle on Linux", () => {
    expect(resolveTailscale({ PATH: "" }, "linux", files(["/Applications/Tailscale.app/Contents/MacOS/Tailscale"]))).toBeNull();
    expect(resolveTailscale({ PATH: "" }, "linux", files(["/usr/bin/tailscale"]))).toBe("/usr/bin/tailscale");
  });
});

describe("controllerCommand", () => {
  it("uses the binary next to tesseract, or the override", () => {
    const probe = files(["/Users/me/.tesseract/bin/tesseract-controller"]);
    expect(controllerCommand("/Users/me/.tesseract/bin/tesseract", {}, "darwin", probe)).toEqual(["/Users/me/.tesseract/bin/tesseract-controller"]);
    expect(controllerCommand("/tmp/tesseract", {}, "darwin", probe)).toBeNull();
    expect(controllerCommand("/tmp/tesseract", { TESSERACT_CONTROLLER_COMMAND: "bun /repo/apps/controller/src/index.ts" }, "linux", probe)).toEqual([
      "bun",
      "/repo/apps/controller/src/index.ts",
    ]);
  });
});

describe("planHostService", () => {
  const input = {
    home: "/Users/me",
    uid: 501,
    command: ["/Users/me/.tesseract/bin/tesseract-controller"],
    bind: "100.64.0.7",
    tailscale: "/Applications/Tailscale.app/Contents/MacOS/Tailscale",
    env: { HOME: "/Users/me", SHELL: "/bin/zsh", SECRET: "x" },
  };

  it("writes a LaunchAgent on macOS", () => {
    const plan = planHostService({ ...input, platform: "darwin" });
    expect(plan.kind).toBe("launchd");
    expect(plan.file).toBe("/Users/me/Library/LaunchAgents/dev.tesseract.host-shell.plist");
    expect(plan.logDir).toBe("/Users/me/Library/Logs/Tesseract");
    expect(plan.text).toContain("<string>dev.tesseract.host-shell</string>");
    expect(plan.text).toContain(
      [
        "    <string>/Users/me/.tesseract/bin/tesseract-controller</string>",
        "    <string>host</string>",
        "    <string>serve</string>",
        "    <string>--bind</string>",
        "    <string>100.64.0.7</string>",
      ].join("\n"),
    );
    expect(plan.text).toContain("<key>RunAtLoad</key>\n  <true/>");
    expect(plan.text).toContain("<key>KeepAlive</key>\n  <true/>");
    expect(plan.text).toContain(
      "<string>/Applications/Tailscale.app/Contents/MacOS:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin</string>",
    );
    expect(plan.text).toContain("<string>/Users/me/Library/Logs/Tesseract/host-shell.log</string>");
    expect(plan.text).not.toContain("SECRET");
    expect(plan.install.map((step) => [step.file, ...step.args].join(" "))).toEqual([
      "launchctl bootout gui/501/dev.tesseract.host-shell",
      "launchctl bootstrap gui/501 /Users/me/Library/LaunchAgents/dev.tesseract.host-shell.plist",
      "launchctl enable gui/501/dev.tesseract.host-shell",
    ]);
    expect(plan.install[0]?.optional).toBe(true);
    expect(plan.install[1]?.optional).toBeUndefined();
    expect(plan.install[1]?.retries).toBeGreaterThan(0);
  });

  it("writes a systemd user unit on Linux", () => {
    const plan = planHostService({ ...input, platform: "linux", home: "/home/me", command: ["/home/me/my bin/tesseract-controller"] });
    expect(plan.kind).toBe("systemd");
    expect(plan.file).toBe("/home/me/.config/systemd/user/tesseract-host-shell.service");
    expect(plan.text).toContain('ExecStart="/home/me/my bin/tesseract-controller" host serve --bind 100.64.0.7');
    expect(plan.text).toContain("Environment=HOME=/home/me");
    expect(plan.text).toContain("Restart=always");
    expect(plan.install.map((step) => step.args.join(" "))).toEqual([
      "--user daemon-reload",
      "--user enable tesseract-host-shell.service",
      "--user restart tesseract-host-shell.service",
    ]);
    expect(plan.status.args).toEqual(["--user", "is-active", "tesseract-host-shell.service"]);
  });

  it("escapes XML and keeps only the listed env keys", () => {
    expect(launchdPlist("a&b", ["<x>"], { K: '"v"' }, "/l")).toContain("<string>&lt;x&gt;</string>");
    expect(launchdPlist("a&b", [], {}, "/l")).toContain("<string>a&amp;b</string>");
    expect(serviceEnv({ platform: "darwin", env: { SHELL: "/bin/zsh", TOKEN: "t" }, home: "/h", tailscale: null })).toEqual({
      SHELL: "/bin/zsh",
      HOME: "/h",
      PATH: "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin",
    });
    expect(systemdUnit(["/bin/x"], { A: "b c" })).toContain('Environment="A=b c"');
  });

  it("turns on iOS Simulator support on macOS with --ios or the caller's TESSERACT_IOS", () => {
    const off = planHostService({ ...input, platform: "darwin" });
    expect(off.ios).toBe(false);
    expect(off.text).not.toContain("TESSERACT_IOS");

    const on = planHostService({ ...input, platform: "darwin", ios: true, env: { ...input.env, TESSERACT_IOS: "off" } });
    expect(on.ios).toBe(true);
    expect(on.text).toContain("<key>TESSERACT_IOS</key>\n    <string>1</string>");

    const passed = planHostService({
      ...input,
      platform: "darwin",
      env: {
        ...input.env,
        TESSERACT_IOS: "on",
        TESSERACT_IDB: "/opt/idb",
        TESSERACT_XCRUN: "/x/xcrun",
        TESSERACT_ADB: "/a",
        TESSERACT_FFMPEG: "/f/ffmpeg",
        TESSERACT_SIMCAP: "/s/tesseract-simcap",
      },
    });
    expect(passed.ios).toBe(true);
    expect(passed.text).toContain("<key>TESSERACT_IDB</key>\n    <string>/opt/idb</string>");
    expect(passed.text).toContain("<key>TESSERACT_XCRUN</key>");
    expect(passed.text).toContain("<key>TESSERACT_FFMPEG</key>\n    <string>/f/ffmpeg</string>");
    expect(passed.text).toContain("<key>TESSERACT_SIMCAP</key>\n    <string>/s/tesseract-simcap</string>");
    expect(passed.text).not.toContain("TESSERACT_ADB");
  });

  it("leaves iOS settings out on Linux", () => {
    const plan = planHostService({ ...input, platform: "linux", ios: true, env: { ...input.env, TESSERACT_IOS: "1" } });
    expect(plan.ios).toBeNull();
    expect(plan.text).not.toContain("TESSERACT_IOS");
  });
});

describe("tailscale serve", () => {
  it("builds the serve commands", () => {
    expect(tailscaleServeArgs(8443, "100.64.0.7")).toEqual(["serve", "--bg", "--https=8443", "http://100.64.0.7:7701"]);
    expect(tailscaleServeOffArgs(8443)).toEqual(["serve", "--https=8443", "off"]);
  });

  it("finds the entry for the port in serve status", () => {
    const status = JSON.stringify({
      Web: {
        "mac.example.ts.net:8443": { Handlers: { "/": { Proxy: "http://100.64.0.7:7701" } } },
        "mac.example.ts.net:443": { Handlers: { "/": { Proxy: "http://127.0.0.1:3000" } } },
      },
    });
    expect(serveEntry(status, 8443)).toBe("https://mac.example.ts.net:8443 → http://100.64.0.7:7701");
    expect(serveEntry(status, 9443)).toBeNull();
    expect(serveEntry("not json", 8443)).toBeNull();
  });
});

describe("install choices", () => {
  it("applies the options over the saved choices", () => {
    const choices = installChoices(BASE, { ...OPTIONS, hostname: "mac-sandbox", components: [], image: "ghcr.io/me/sandbox:1" }, null);
    expect(choices).toMatchObject({
      mode: "tailscale",
      tsAuthKey: "tskey-auth-1",
      tailnetDomain: "example.ts.net",
      hostname: "mac-sandbox",
      components: [],
      image: "ghcr.io/me/sandbox:1",
    });
    expect(installChoices(BASE, { ...OPTIONS, mode: "host-tailscale", authKey: null }, "100.64.0.7")).toMatchObject({
      mode: "host-tailscale",
      tsAuthKey: "",
      bindAddr: "100.64.0.7",
      hostname: "tesseract-sandbox",
    });
  });

  it("builds, reuses or pulls the image", () => {
    expect(imageMode({ build: true, image: null }, true)).toBe("build");
    expect(imageMode({ build: false, image: null }, true)).toBe("existing");
    expect(imageMode({ build: false, image: null }, false)).toBe("pull");
    expect(imageMode({ build: false, image: "ghcr.io/me/sandbox:1" }, true)).toBe("pull");
  });

  it("parses the saved server state", () => {
    const direct = { httpsPort: 8444, bind: "100.64.0.1", serviceFile: "/x/tesseract-direct.service" };
    expect(parseServerState(JSON.stringify({ direct })).direct).toEqual(direct);
    const empty = { direct: null, httpsPort: null, bind: null, serviceFile: null, tailscale: null, ios: null };
    expect(parseServerState(null)).toEqual(empty);
    expect(parseServerState('{"httpsPort":8443,"bind":"100.64.0.7","serviceFile":"/f","tailscale":"/t"}')).toEqual({
      direct: null,
      httpsPort: 8443,
      bind: "100.64.0.7",
      serviceFile: "/f",
      tailscale: "/t",
      ios: null,
    });
    expect(parseServerState('{"ios":true}')).toMatchObject({ ios: true });
    expect(parseServerState("{")).toEqual(empty);
  });

  it("gives the services the variables direct access depends on", () => {
    const env = { XDG_DATA_HOME: "/d", TESSERACT_HOST_WORKSPACE: "/w", TESSERACT_PROJECTS_ROOT: "/p", TESSERACT_CLAUDE_ACCOUNTS: "a=/x" };
    expect(serviceEnv({ env, home: "/h", tailscale: null, platform: "linux" })).toMatchObject(env);
  });

  it("registers the direct service before the old controller is stopped", () => {
    const base = { home: "/h", uid: 501, command: ["c"], bind: "127.0.0.1", tailscale: null, env: {}, service: "direct" as const };
    const lines = (steps: { args: string[] }[]) => steps.map((step) => step.args.join(" "));
    const linux = planHostService({ ...base, platform: "linux" });
    expect(lines(linux.install)).toEqual(["--user daemon-reload", "--user enable tesseract-direct.service"]);
    expect(lines(linux.takeover)).toEqual(["--user restart tesseract-direct.service"]);
    const mac = planHostService({ ...base, platform: "darwin" });
    expect(lines(mac.install).join()).toContain("bootstrap");
    expect(lines(mac.takeover)).toEqual(["kickstart gui/501/dev.tesseract.direct"]);
  });

  it("keeps the record of a service an install skips", () => {
    const direct = { httpsPort: 8444, bind: "100.64.0.9", serviceFile: "/d" };
    const previous = { direct, httpsPort: 8443, bind: "100.64.0.9", serviceFile: "/s", tailscale: "/t", ios: null };
    expect(nextServerState(previous, { tailscale: null, direct: null, shell: null })).toEqual(previous);
  });
});
