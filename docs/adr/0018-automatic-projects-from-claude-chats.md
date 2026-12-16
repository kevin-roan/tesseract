# ADR 0018: Automatic projects from Claude chats

- **Status:** Accepted
- **Date:** 2026-12-15

## Context

Even with direct access (ADR 0015) a project only shows up after someone links it: `tesseract add`, `--unsafe-repo`,
the folder picker, or a sandbox `--sync`. People already work in those folders with Claude Code, so the step is pure
friction, and chats in folders nobody linked had no project (`GET /v1/sessions` returned `projectId: null`).

## Decision

1. **The host workspace controller discovers projects from Claude Code transcripts.** With `TESSERACT_AUTO_PROJECTS`
   (default on, `host` runtime only) it reads the cwd of every transcript of every known Claude account at start and
   every 30 s. A cwd that exists inside the home or the projects root and does not already belong to a project
   (innermost link, or the monorepo root rule) is linked as `projects/<id>`: its git toplevel, else the folder itself.
   Collisions get `-2`, `-3`, … deterministically. `project.updated` tells connected clients.
2. **Cheap and conservative.** Only the first 64 KiB of a transcript is read, each file once; chat dirs are listed
   again only when they change. `/`, the home, the projects root, the workspace, Claude config dirs, temp dirs and
   plain folders that hold linked projects are never linked. A project the user removed (`removed-projects.json`)
   never comes back on its own.
3. **Wire additions are optional.** `Project.kind` (`ProjectKind`: framework plus `bun`, `rust`, `go`; unknown values
   parse as `unknown`) and `Project.source` (`"claude" | "user"`). Older clients ignore them; older controllers omit them.
4. **Direct access over Tailscale is the product.** Phones reach this controller over Tailscale only. Linking and syncing
   (`tesseract add`, `--sync`, `--unsafe-repo`) stay for compatibility but are no longer needed. The sandbox and its
   controller code paths stay; clients hide them behind feature flags.

## Consequences

- Every folder Claude Code ran in under the home becomes visible to paired devices, which could already open any of
  them through `GET /v1/host/folders`; the boundary is still the token, the bind rules and the tailnet.
- Removing a discovered project is the way to hide it; `TESSERACT_AUTO_PROJECTS=0` turns discovery off.
- Only transcripts written in the last 30 days count, so long-untouched folders are not linked. The desktop sidebar
  folds projects without Claude use (app runs or Claude Code chats) in 30 days under "older projects".
- A chat in a non-git folder makes that folder a project, even when it is only a scratch folder.
- A migration adds `discovered_projects` so `Project.source` survives restarts.
