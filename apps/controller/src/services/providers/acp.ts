import { AGENT_SESSION_ID_PATTERN } from "@tesseract/protocol";
import { signalGroup } from "../../core/process-group";
import { asObject, asString, firstText, parseJsonLine, type Json } from "./json";
import type { ForkContext } from "./types";

const PROTOCOL_VERSION = 1;
const FORK_TIMEOUT_MS = 60_000;
/** How long the server may take to save the copy and exit once its stdin closed. */
const EXIT_GRACE_MS = 5_000;

type ForkServer = Pick<ForkContext, "sessionId" | "cwd" | "env" | "signal"> & { argv: readonly string[]; name: string; timeoutMs?: number };

/** Copies a session with the `session/fork` of a CLI's Agent Client Protocol server; resolves to the copy's id. */
export async function forkAcpSession({ argv, name, sessionId, cwd, env, signal, timeoutMs = FORK_TIMEOUT_MS }: ForkServer): Promise<string> {
  signal.throwIfAborted();
  const proc = Bun.spawn([...argv], { cwd, env, stdin: "pipe", stdout: "pipe", stderr: "ignore", detached: true });
  const kill = () => signalGroup(proc.pid, "SIGKILL");
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    kill();
  }, timeoutMs);
  signal.addEventListener("abort", kill, { once: true });

  const messages = readMessages(proc.stdout);
  const request = async (id: number, method: string, params: Json): Promise<Json> => {
    proc.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
    await proc.stdin.flush();
    for (let next = await messages.next(); !next.done; next = await messages.next()) {
      const message = next.value;
      if (message.id !== id || message.method !== undefined) continue;
      if (message.error) throw new Error(firstText(asObject(message.error), ["message"]) ?? `${name} could not copy it`);
      return asObject(message.result);
    }
    signal.throwIfAborted();
    throw new Error(timedOut ? `${name} did not copy it in time` : `${name} stopped before it was copied`);
  };

  try {
    const { agentCapabilities } = await request(1, "initialize", { protocolVersion: PROTOCOL_VERSION, clientCapabilities: {} });
    if (!asObject(asObject(agentCapabilities).sessionCapabilities).fork) throw new Error(`this version of ${name} cannot fork chats; update it`);
    const copy = asString((await request(2, "session/fork", { sessionId, cwd, mcpServers: [] })).sessionId);
    if (!copy || copy === sessionId || !AGENT_SESSION_ID_PATTERN.test(copy)) throw new Error(`${name} did not name the copy`);
    void proc.stdin.end();
    await Promise.race([proc.exited, Bun.sleep(EXIT_GRACE_MS)]);
    signal.throwIfAborted();
    return copy;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", kill);
    kill();
  }
}

async function* readMessages(stream: ReadableStream<Uint8Array>): AsyncGenerator<Json, void> {
  const decoder = new TextDecoder();
  let rest = "";
  for await (const chunk of stream) {
    const lines = (rest + decoder.decode(chunk, { stream: true })).split("\n");
    rest = lines.pop() ?? "";
    for (const line of lines) {
      const message = parseJsonLine(line);
      if (message) yield message;
    }
  }
}
