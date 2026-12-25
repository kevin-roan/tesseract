import type { Hono } from "hono";
import { realpath, stat } from "node:fs/promises";
import { isAbsolute } from "node:path";
import { AgentRunQuerySchema, AgentRunSearchQuerySchema, AnswerAgentQuestionSchema, ArchiveAgentRunsSchema, AutoResumeAgentRunSchema, DeleteAgentRunsSchema, MarkAgentRunSchema, ProjectFileQuerySchema, routePatterns, StartAgentRunSchema } from "@tesseract/protocol";
import type { Services } from "../../services";
import { badRequest } from "../../core/errors";
import { fileResponse } from "../file-response";
import { idParam, jsonBody, parseWith } from "../validation";

const IMAGE_TYPES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp" };
const MAX_IMAGE_BYTES = 25 * 1024 * 1024;

const isTruthy = (flag: string | undefined) => flag === "1" || flag === "true";

export function registerAgentRoutes(app: Hono, services: Services): void {
  const { rest } = routePatterns;
  const { agentRuns } = services;

  app.get(rest.agentRuns, (c) => {
    const query = parseWith(AgentRunQuerySchema, c.req.query(), "query");
    return c.json(agentRuns.list({ projectId: query.projectId, archived: isTruthy(query.archived), all: isTruthy(query.all) }));
  });

  app.post(rest.agentRuns, async (c) => {
    const input = await jsonBody(c, StartAgentRunSchema);
    return c.json(await agentRuns.request(input), 201);
  });

  app.get(rest.agentRunSearch, (c) => {
    const { q, limit } = parseWith(AgentRunSearchQuerySchema, c.req.query(), "query");
    return c.json(agentRuns.search(q, limit));
  });

  app.post(rest.agentRunsArchive, async (c) => c.json(agentRuns.archive(await jsonBody(c, ArchiveAgentRunsSchema))));

  app.post(rest.agentRunsDelete, async (c) => c.json(agentRuns.delete(await jsonBody(c, DeleteAgentRunsSchema))));

  // Images the agent mentions by absolute path (e.g. screenshots in /tmp), so the chat can show them.
  app.get(rest.agentImage, async (c) => {
    const { path } = parseWith(ProjectFileQuerySchema, c.req.query(), "query");
    const mime = IMAGE_TYPES[/\.([^./]+)$/.exec(path)?.[1]?.toLowerCase() ?? ""];
    if (!isAbsolute(path) || !mime) throw badRequest("path must be an absolute path to an image file");
    const real = await realpath(path).catch(() => null);
    const info = real ? await stat(real).catch(() => null) : null;
    if (!real || !info?.isFile()) throw badRequest("image not found");
    if (info.size > MAX_IMAGE_BYTES) throw badRequest("image is too large");
    return fileResponse(real, {
      fileName: path.slice(path.lastIndexOf("/") + 1),
      contentType: mime,
      disposition: "inline",
      headers: { "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "sandbox" },
    });
  });

  app.get(rest.agentRun, (c) => c.json(agentRuns.get(idParam(c, "agentRun"))));

  app.get(rest.agentRunChanges, async (c) => c.json(await agentRuns.changes(idParam(c, "agentRun"))));

  app.post(rest.agentRunAnswer, async (c) => c.json(agentRuns.answer(idParam(c, "agentRun"), await jsonBody(c, AnswerAgentQuestionSchema))));

  app.post(rest.agentRunNeedsMe, async (c) => c.json(agentRuns.mark(idParam(c, "agentRun"), await jsonBody(c, MarkAgentRunSchema))));

  app.post(rest.agentRunAutoResume, async (c) => c.json(agentRuns.autoResume(idParam(c, "agentRun"), await jsonBody(c, AutoResumeAgentRunSchema))));

  app.get(rest.agentRunShells, (c) => c.json(agentRuns.shells(idParam(c, "agentRun"))));

  app.get(rest.agentRunShellLog, async (c) => c.json(await agentRuns.shellLog(idParam(c, "agentRun"), c.req.param("shellId") ?? "")));

  app.delete(rest.agentRun, async (c) => c.json(await agentRuns.cancel(idParam(c, "agentRun"))));
}
