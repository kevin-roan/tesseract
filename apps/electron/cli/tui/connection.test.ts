import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { dirname, join } from "node:path";
import type { TesseractClient } from "@tesseract/client";
import { buildPairingLink, type Project } from "@tesseract/protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { tempSandbox, type Sandbox } from "../testing";
import { connectController, linkHostFolder, pairFromConnection, resolveOrLinkProject, switchToMachine } from "./connection";
import { TUI_LABELS } from "./labels";

const TOKEN = "t".repeat(43);

let sandbox: Sandbox;
let server: Server;
let baseUrl: string;
let runtimeKind: "host" | "sandbox";

function makeProject(overrides: Partial<Project>): Project {
  return {
    id: "retail-app",
    name: "retail-app",
    path: "/home/me/work/retail-app",
    framework: "node",
    packageManager: "bun",
    scripts: [],
    dependenciesInstalled: true,
    buildTargets: [],
    git: null,
    confidential: false,
    claudeAccountId: null,
    runtime: "host",
    ...overrides,
  };
}

function seed(data: Record<string, unknown>): void {
  mkdirSync(dirname(sandbox.configFile), { recursive: true });
  writeFileSync(sandbox.configFile, JSON.stringify(data));
}

beforeEach(async () => {
  sandbox = tempSandbox();
  runtimeKind = "sandbox";
  server = createServer((req, res) => {
    if (req.url === "/v1/health") {
      res.writeHead(200, { "content-type": "application/json" }).end(
        JSON.stringify({
          ok: true,
          version: "1.2.3",
          protocolVersion: 1,
          sandboxId: "sbx_test",
          runtime: runtimeKind,
        }),
      );
      return;
    }
    res.writeHead(404).end();
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${port}`;
});

afterEach(async () => {
  await new Promise((resolve) => server.close(resolve));
  sandbox.cleanup();
});

describe("connectController", () => {
  it("uses TESSERACT_DESKTOP_URL and TESSERACT_TOKEN before config.json", async () => {
    seed({ url: "http://100.64.0.99:7700", token: "other-token", name: "northwind" });
    const result = await connectController({
      runtime: sandbox.runtime,
      env: { ...sandbox.env, TESSERACT_DESKTOP_URL: baseUrl, TESSERACT_TOKEN: TOKEN, TESSERACT_DESKTOP_NAME: "workstation" },
      cwd: sandbox.root,
    });
    expect(result.connection).toEqual({
      baseUrl,
      token: TOKEN,
      name: "workstation",
      runtime: "sandbox",
      source: "env",
      version: "1.2.3",
    });
  });

  it("uses a reachable non-direct remote connection from config.json", async () => {
    seed({
      url: baseUrl,
      token: TOKEN,
      name: "northwind",
      machines: [{ url: baseUrl, name: "northwind", token: TOKEN }],
    });
    const result = await connectController({
      runtime: sandbox.runtime,
      env: sandbox.env,
      cwd: sandbox.root,
    });
    expect(result.connection.source).toBe("config");
    expect(result.connection.name).toBe("northwind");
    expect(result.connection.version).toBe("1.2.3");
  });

  it("connects to an explicit --device saved machine including direct entries", async () => {
    runtimeKind = "host";
    seed({
      machines: [{ url: baseUrl, name: "workstation", token: TOKEN, direct: true, local: true }],
    });
    const result = await connectController({
      runtime: sandbox.runtime,
      env: sandbox.env,
      cwd: sandbox.root,
      device: "WORKSTATION",
    });
    expect(result.connection).toMatchObject({
      baseUrl,
      name: "workstation",
      runtime: "host",
      source: "device",
    });
  });

  it("reports a clear error when config has a sealed token and no controller is reachable", async () => {
    seed({ url: "http://127.0.0.1:1", tokenSealed: "sealed-bytes" });
    await expect(
      connectController({
        runtime: sandbox.runtime,
        env: { ...sandbox.env, TESSERACT_CONTROLLER_COMMAND: "/nonexistent/tesseract-controller" },
        cwd: sandbox.root,
      }),
    ).rejects.toThrow(TUI_LABELS.status.sealedToken);
  });

  it("switches active machine and persists it without dropping the machines list", async () => {
    const secondMachine = { url: baseUrl, name: "northwind", token: TOKEN };
    seed({
      url: "http://100.64.0.1:7700",
      token: "old-token",
      name: "old",
      machines: [
        { url: "http://100.64.0.1:7700", name: "old", token: "old-token" },
        secondMachine,
      ],
    });
    const switched = await switchToMachine(sandbox.configFile, secondMachine);
    expect(switched.connection).toMatchObject({ baseUrl, name: "northwind", source: "config" });
    const saved = JSON.parse(readFileSync(sandbox.configFile, "utf8")) as Record<string, unknown>;
    expect(saved).toMatchObject({ url: baseUrl, name: "northwind", token: TOKEN });
    expect(Array.isArray(saved.machines)).toBe(true);
    expect((saved.machines as unknown[]).length).toBe(2);
  });

  it("builds a pairing link from a sandbox connection", async () => {
    const result = await pairFromConnection(
      { baseUrl, token: TOKEN, name: "northwind", runtime: "sandbox", source: "config" },
      sandbox.runtime,
      sandbox.env,
    );
    expect(result).toEqual({
      link: buildPairingLink({ url: baseUrl, token: TOKEN, name: "northwind" }),
      url: baseUrl,
      name: "northwind",
    });
  });
});

describe("resolveOrLinkProject and linkHostFolder", () => {
  it("picks by id/name or innermost matching directory path", async () => {
    const outerDir = join(sandbox.root, "northwind");
    const innerDir = join(outerDir, "retail-app");
    const subDir = join(innerDir, "src");
    mkdirSync(subDir, { recursive: true });
    const outer = makeProject({ id: "northwind", name: "Northwind", path: outerDir });
    const inner = makeProject({ id: "retail-app", name: "Retail App", path: innerDir });
    const client = { listProjects: vi.fn().mockResolvedValue([outer, inner]), createProject: vi.fn() } as unknown as TesseractClient;
    const connection = { baseUrl, token: TOKEN, name: "workstation", runtime: "host" as const, source: "direct" as const };

    expect((await resolveOrLinkProject(client, connection, { cwd: subDir, project: "retail app" })).project?.id).toBe("retail-app");
    expect((await resolveOrLinkProject(client, connection, { cwd: subDir })).project?.id).toBe("retail-app");
    expect(client.createProject).not.toHaveBeenCalled();
  });

  it("auto-links missing host folders when requested and returns null on rejection", async () => {
    const folder = join(sandbox.root, "new-repo");
    mkdirSync(folder, { recursive: true });
    const createdProject = makeProject({ id: "new-repo", name: "new-repo", path: folder });
    const client = {
      listProjects: vi.fn().mockResolvedValue([]),
      createProject: vi.fn().mockResolvedValue({ project: createdProject }),
    } as unknown as TesseractClient;
    const connection = { baseUrl, token: TOKEN, name: "workstation", runtime: "host" as const, source: "direct" as const };

    const linked = await resolveOrLinkProject(client, connection, { cwd: sandbox.root, path: folder });
    expect(linked.project?.id).toBe("new-repo");
    expect(linked.projects).toHaveLength(1);

    const rejectedClient = {
      listProjects: vi.fn().mockResolvedValue([]),
      createProject: vi.fn().mockRejectedValue(new Error("cannot link home directory")),
    } as unknown as TesseractClient;
    const fallback = await resolveOrLinkProject(rejectedClient, connection, { cwd: folder, autoLink: true });
    expect(fallback.project).toBeNull();
    expect(fallback.projects).toEqual([]);

    const manual = await linkHostFolder(client, folder, "custom");
    expect(manual.id).toBe("new-repo");
    expect(client.createProject).toHaveBeenLastCalledWith({ name: "custom", path: folder });
  });
});
