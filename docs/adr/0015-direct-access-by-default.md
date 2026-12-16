# ADR 0015: Direct access by default, sandbox optional

- **Status:** Accepted
- **Date:** 2026-11-25

## Context

Keeping a project in a sandbox and on the host in step (push, pull, conflicts, revert) is the largest source of
friction. The host workspace controller (`tesseract --unsafe-repo`, `TESSERACT_RUNTIME=host`, port 7702) already runs
the whole controller API on the host against the real repositories, but it is an opt-in side path.

## Decision

1. **The host workspace controller is the default machine.** Clients call it "direct access" / "This computer".
   Docker, the image and sync are only needed after the user adds a sandbox. Sandbox code stays and keeps working.
2. **The wire discriminator stays `runtime: "sandbox" | "host"`.** Clients hide display, sync-back and the linked
   emulator when it is `host`. A bare controller still defaults to `sandbox`, because the image starts it that way;
   direct access always starts it through `host workspace serve`.
3. **Projects are added from any client.** On the `host` runtime `POST /v1/projects` is allowed:
   - `path` (absolute, existing directory inside an allowed root, point 4): link it in place. Rejected on `sandbox`.
   - `gitUrl`: clone into `<projectsRoot>/<id>` and link it.
   - neither: create `<projectsRoot>/<id>`, `git init`, link it.
   `projectsRoot` is `TESSERACT_PROJECTS_ROOT`, else `~/Projects` when it exists, else `~/tesseract`.
   An existing non-empty target is a 409, never overwritten.
   `DELETE /v1/projects/:id` only removes the link; the repository stays. `POST …/sync` stays refused.
4. **`GET /v1/host/folders?path=<abs>`** (`host` runtime only, 400 on `sandbox`; bearer auth):
   `HostFolders { path, parent: string | null, home, entries: { name, path, git: boolean, projectId: string | null }[] }`.
   Directories only, hidden ones skipped, sorted, at most 500, symlinks resolved. Two roots are allowed, after
   `realpath`: the home and `projectsRoot` (often a symlink to another drive); anything else is refused. The listing of
   the home includes the projects root under its own name. The same containment applies to `path` in `POST /v1/projects`.
   `path` defaults to the home. Client: `hostFolders(path?)`.
5. **Binding is unchanged:** loopback or the tailnet address, never every interface. Without Tailscale the desktop and
   CLI bind `127.0.0.1` (the desktop works; the phone needs a tailnet).
6. **Desktop:** starts the controller at launch and lists it as the local machine "This computer". It becomes the
   active machine when there is no active connection, or once (config flag) when the active one is the local sandbox.
   Remote connections chosen by the user are not switched. Synced projects' host copies are already linked, so they appear.
7. **Headless server:** `tesseract server install` sets up direct access; the sandbox stack is opt-in (`--sandbox`).

## Consequences

- Nothing isolates Claude, processes or terminals from the host user's files: a paired device has that user's shell.
  Tokens, the bind rules and the tailnet are the boundary. Documented in the security model and shown in onboarding.
- `bypassPermissions` stays the default permission mode (headless runs cannot answer prompts);
  `TESSERACT_CLAUDE_PERMISSION_MODE` changes it. Users who want isolation add a sandbox.
