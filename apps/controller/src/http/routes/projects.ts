import type { Hono } from "hono";
import { CreateProjectSchema, HostFoldersQuerySchema, RenameProjectSchema, routePatterns, RunProjectGitSchema, SetProjectClaudeAccountSchema, SetProjectColorSchema, SetProjectHiddenSchema } from "@tesseract/protocol";
import type { Services } from "../../services";
import { badRequest } from "../../core/errors";
import { isSyncFormat } from "../../services/projects";
import { disableIdleTimeout } from "../idle-timeout";
import { jsonBody, parseWith } from "../validation";

export function registerProjectRoutes(app: Hono, services: Services): void {
  const { rest } = routePatterns;

  app.get(rest.projects, async (c) => c.json(await services.projects.list()));

  app.post(rest.projects, async (c) => {
    const input = await jsonBody(c, CreateProjectSchema);
    return c.json(await services.projects.create(input), 201);
  });

  app.get(rest.hostFolders, async (c) => c.json(await services.hostFolders.list(parseWith(HostFoldersQuerySchema, c.req.query(), "query").path)));

  app.get(rest.project, async (c) => c.json(await services.projects.get(c.req.param("id") ?? "")));

  app.delete(rest.project, async (c) => {
    const force = c.req.query("force");
    return c.json(await services.projects.remove(c.req.param("id") ?? "", { force: force === "1" || force === "true" }));
  });

  app.post(rest.projectSync, async (c) => {
    const format = (c.req.header("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
    if (!isSyncFormat(format)) throw badRequest("Send the archive as application/x-tar or application/gzip");
    const body = c.req.raw.body;
    if (!body) throw badRequest("Missing archive body");
    disableIdleTimeout(c);
    const { project, created } = await services.projects.sync(c.req.param("id") ?? "", format, body, {
      confidential: c.req.query("confidential") === "1",
    });
    return c.json(project, created ? 201 : 200);
  });

  app.put(rest.projectClaudeAccount, async (c) => {
    const { accountId } = await jsonBody(c, SetProjectClaudeAccountSchema);
    if (accountId !== null) services.claudeAccounts.requireUsable(accountId);
    return c.json(await services.projects.setClaudeAccount(c.req.param("id") ?? "", accountId));
  });

  app.put(rest.projectName, async (c) => {
    const { name } = await jsonBody(c, RenameProjectSchema);
    return c.json(await services.projects.rename(c.req.param("id") ?? "", name));
  });

  app.put(rest.projectHidden, async (c) => {
    const { hidden } = await jsonBody(c, SetProjectHiddenSchema);
    return c.json(await services.projects.setHidden(c.req.param("id") ?? "", hidden));
  });

  app.put(rest.projectColor, async (c) => {
    const { color } = await jsonBody(c, SetProjectColorSchema);
    return c.json(await services.projects.setColor(c.req.param("id") ?? "", color));
  });

  app.get(rest.projectGit, async (c) => c.json(await services.projects.gitDetails(c.req.param("id") ?? "")));

  app.get(rest.projectGitDiff, async (c) => c.json(await services.projects.gitDiff(c.req.param("id") ?? "")));

  app.post(rest.projectGit, async (c) => {
    const input = await jsonBody(c, RunProjectGitSchema);
    disableIdleTimeout(c);
    return c.json(await services.projects.runGit(c.req.param("id") ?? "", input));
  });
}
