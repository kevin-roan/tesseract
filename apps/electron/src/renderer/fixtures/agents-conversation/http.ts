import { routePatterns, type AgentRun, type CreateUpload, type StartAgentRun } from "@tesseract/protocol";
import { sampleTranscription, sampleUpload } from "@tesseract/protocol/fixtures";
import { parityConversationDetail } from "../agents/gtk-parity";
import { searchRuns } from "../agents/http";
import { isScenario } from "../scenario";
import { isGtkParity } from "../shell/parity";
import { defineHttpFixtures, FixtureReply, reply } from "../types";
import { CONVERSATION_THUMBNAIL_SVG, conversationDetail } from "./data";

export const SCENARIOS = {
  loadError: "conversation-load-error",
  followUpError: "conversation-follow-up-error",
  stopError: "conversation-stop-error",
} as const;

const rest = routePatterns.rest;
const notFound = () => reply(404, { error: { code: "not_found", message: "Agent run not found" } });
const unavailable = (message: string) => reply(503, { error: { code: "unavailable", message } });

export default defineHttpFixtures([
  // Before `agentRun`, whose `:id` would match it too.
  { method: "GET", path: rest.agentRunSearch, respond: searchRuns },
  {
    method: "GET",
    path: rest.agentRun,
    respond: ({ params }) => {
      if (isScenario(SCENARIOS.loadError)) return unavailable("The controller is restarting");
      if (isGtkParity()) return parityConversationDetail(params[0] ?? "") ?? notFound();
      return conversationDetail(params[0] ?? "") ?? notFound();
    },
  },
  {
    method: "DELETE",
    path: rest.agentRun,
    respond: ({ params }) => {
      if (isScenario(SCENARIOS.stopError)) return unavailable("Claude did not respond to the stop signal");
      const detail = conversationDetail(params[0] ?? "");
      if (!detail) return notFound();
      const { events: _events, ...run } = detail;
      return { ...run, state: "cancelled", endedAt: new Date().toISOString() } satisfies AgentRun;
    },
  },
  {
    method: "POST",
    path: rest.agentRuns,
    respond: ({ body }) => {
      if (isScenario(SCENARIOS.followUpError)) return unavailable("Claude is busy with another run");
      const request = body as StartAgentRun;
      const forkedRun = request.fork && "runId" in request.fork ? conversationDetail(request.fork.runId) : undefined;
      const run: AgentRun = {
        id: `run_conv_${Date.now().toString(36)}`,
        projectId: request.projectId ?? null,
        prompt: request.prompt,
        title: null,
        agent: "claude",
        providerId: null,
        mode: null,
        model: null,
        effort: null,
        attachments: [],
        sessionId: request.resumeSessionId ?? null,
        forkedFromRunId: forkedRun?.id ?? null,
        forkedFromSessionId: request.fork ? ("sessionId" in request.fork ? request.fork.sessionId : (forkedRun?.sessionId ?? null)) : null,
        claudeAccountId: "claude-work",
        state: "running",
        startedAt: new Date().toISOString(),
        endedAt: null,
        usage: null,
        result: null,
        error: null,
        archivedAt: null,
      };
      return run;
    },
  },
  {
    method: "GET",
    path: rest.uploadContent,
    respond: () => new FixtureReply(200, CONVERSATION_THUMBNAIL_SVG, "image/svg+xml"),
  },
  {
    method: "POST",
    path: rest.uploads,
    respond: ({ body }) => {
      const upload = body as Partial<CreateUpload>;
      const audio = upload.mimeType?.startsWith("audio/") ?? false;
      return reply(201, { ...sampleUpload, name: upload.name ?? sampleUpload.name, mimeType: upload.mimeType ?? sampleUpload.mimeType, kind: audio ? "audio" : sampleUpload.kind });
    },
  },
  { method: "POST", path: rest.transcriptions, respond: () => reply(200, sampleTranscription) },
]);
