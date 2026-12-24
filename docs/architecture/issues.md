# Issues (project management)

Linear-style issue tracking, per project or without a project. The user writes
issues; an issue assigned to **Claude** is worked on by the controller as an agent run
in its project (or in the workspace when it has none). Types live in `packages/protocol/src/schemas/issues.ts`, client methods in
`packages/client` (`listIssues`, `createIssue`, `getIssue`, `updateIssue`,
`deleteIssue`, `commentOnIssue`, `dispatchIssue`).

## Model

- `Issue { id (iss_…), projectId (null: no project), number, title, description
  (markdown), status, priority, assignee, assigneeName, labels, sortOrder, agentRunId,
  agentState, sessionId, createdAt, updatedAt, completedAt, archivedAt }`.
- `number` is a per-project sequence starting at 1 (never reused); the issues without a
  project share their own sequence. UIs show `issueIdentifier(issue)` from
  `@tesseract/protocol`: `<PROJECT-ID uppercased>-<number>` (e.g. `MOBILE-12`), or
  `ISSUE-<number>` without a project.
- Moving an issue to another project (or to/from no project) with `PATCH projectId`
  gives it the next number of the target sequence and puts it at the top of its column.
- `status`: `backlog | todo | in_progress | in_review | done | canceled` (board
  order). `done`/`canceled` are closed; entering them sets `completedAt`, leaving
  them clears it.
- `priority`: `none | urgent | high | medium | low`.
- `assignee`: `me | claude | person | null`. `assigneeName` (trimmed, 1–64 chars) names
  the person: required when `assignee` is `person`, always null otherwise. A `PATCH`
  that keeps `person` without `assigneeName` keeps the stored name.
- `IssueComment { id (isc_…), issueId, author: me | claude | system, body,
  agentRunId, createdAt }` is the activity feed.

## REST (all bearer-authenticated)

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/v1/issues?projectId=&status=&assignee=` | — | `Issue[]`, ordered by status (board order), `sortOrder`, then `number` desc; at most `LIMITS.maxIssueList`. `projectId=none` lists the issues without a project; no `projectId` lists every issue |
| POST | `/v1/issues` | `NewIssue` = `CreateIssue & { projectId?: ProjectId \| null }` | `201 Issue`; `projectId` null or omitted creates an issue without a project; 404 unknown project. Same defaults as below |
| POST | `/v1/projects/:id/issues` | `CreateIssue { title, description?, status?, priority?, assignee?, assigneeName?, labels? }` | `201 Issue`; 404 unknown project. Default status `todo` when assigned to Claude, else `backlog`; default priority `none`; `sortOrder` puts it at the top of its column; 400 for `person` without `assigneeName` |
| GET | `/v1/issues/:id` | — | `IssueDetail` (issue + comments oldest first, last `LIMITS.maxIssueComments`) |
| PATCH | `/v1/issues/:id` | `UpdateIssue` (any of `title`, `description`, `status`, `priority`, `assignee`, `assigneeName`, `labels`, `sortOrder`, `projectId`, `archived`) | `200 Issue`; `archived: true` sets `archivedAt` (hidden from `GET /v1/issues`, kept with its comments; cancels a running run), `false` restores it; 404 unknown target project |
| DELETE | `/v1/issues/:id` | — | `200 Issue`; cancels its running agent run; deletes comments |
| POST | `/v1/issues/:id/comments` | `CreateIssueComment` | `201 IssueComment` |
| POST | `/v1/issues/:id/dispatch` | `DispatchIssue` | `200 Issue`: assigns to Claude and starts a run now; 409 while one is running; 409 for a closed issue; 503 without `claude` |

Events on `/v1/events`: `issue.updated { issue }`, `issue.deleted { id, projectId }`,
`issue.commented { comment, projectId }` (`projectId` null for issues without a
project). Deleting a project deletes its issues.

Client: `createIssue(projectId: string | null, body: CreateIssue)` posts to
`/v1/projects/:id/issues`, or to `/v1/issues` with `projectId: null` when null.

## Claude automation

The controller (`IssueService`) starts an agent run (`AgentRunService.start`, the
issue's project as cwd and the project's Claude account; without a project the
workspace as cwd and the default Claude account, like any run without `projectId`) when:

1. an issue is **created** with `assignee: "claude"` and an open status other than
   `backlog`, or
2. an issue is **updated** so that it is assigned to Claude and open and not
   `backlog` (assignee changed to `claude`, or status moved out of
   `backlog`/closed while assigned to Claude), and no run for it is running, or
3. `POST /dispatch` is called (moves `backlog` to `todo` first), or
4. the user (`author: me`) **comments** on an open Claude issue with no running run
   and a known `sessionId`: the comment is sent as a follow-up that resumes the
   session (`resumeSessionId`).

`backlog` means "not yet": assigning a backlog issue to Claude does not start work
until it is moved to `todo` (or dispatched).

`runWith` (`{ agent?, providerId?, model?, effort? }`) is what cases 1–3 run with; null uses the
default provider at that time. A dispatch that names an agent, provider, model or effort saves it as
`runWith`. A follow-up (4) keeps the agent that wrote the session.

The first prompt is built from the issue: identifier, title, description, labels,
priority, prior comments, plus instructions: work in the project, keep changes
focused, and finish with a short summary of what was done. The run's env carries
`TESSERACT_ISSUE_ID`, so Claude may use `tesseract-controller issue …` inside the
sandbox (see below).

Run lifecycle → issue:

- run starts: `status → in_progress`, `agentRunId`, `agentState: running`, a
  `system` comment "The agent started working (run_…)".
- `agent.updated` events keep `agentState` and `sessionId` in sync.
- run `succeeded`: `status → in_review` (unless the issue was closed or moved by
  the user meanwhile, i.e. it is no longer `in_progress`), a `claude` comment with
  the run's `result` text (or "Finished." when empty).
- run `failed`/`cancelled`: `status → todo` if still `in_progress`, a `system`
  comment with the error.
- unassigning Claude, closing the issue, or deleting it cancels a running run.
- after a controller restart, runs left `running` are reconciled from the
  `agent_runs` table on startup.

## In-sandbox CLI

`tesseract-controller issue list|show|create|update|comment` talks to the local
controller. `issue comment <id> <text>` posts as `claude`; `<id>` defaults to
`$TESSERACT_ISSUE_ID`. Claude can split work into new issues with `issue create`
(`POST /v1/issues`), whose `--project` defaults to the project of the current
directory, then of `$TESSERACT_ISSUE_ID`, else no project; `--project none` forces no
project (also for `list` and `update`, which moves the issue). `--assignee person`
needs `--assignee-name <name>`.

## UIs

- **Desktop** (`apps/electron`): an "Issues" tab in project detail: board (columns by
  status, drag to move) and list view, quick create, an issue panel with editable
  title/description, status/priority/assignee/label pickers, "Assign to Claude" /
  "Run Claude now", activity feed with comment composer, and a link to the agent run.
  The sidebar's machine section also has an "Issues" page (`issues`; deep link params
  `issueId`, `projectId`, `create`): every issue (`GET /v1/issues`) in a list grouped by
  status, filtered by project (all / a project / no project) and assignee (all / Claude /
  me / people). Its create dialog and issue panel add a project picker (including "No
  project") and the person assignee (free-text name, earlier names suggested).
- **Mobile** (`apps/mobile`): an "Issues" entry on the project screen: list grouped by
  status with filters (all / Claude / mine), create sheet, issue detail with property
  pickers, assign-to-Claude toggle, activity and comment composer, link to the run.
  The home drawer has an "Issues" entry too: the same screen without `projectId` lists every
  project's issues (`GET /v1/issues`), and its create sheet asks for the project.
  Live updates come from the `issue.*` events.
