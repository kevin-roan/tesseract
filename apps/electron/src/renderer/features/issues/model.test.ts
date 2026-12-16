import { describe, expect, it } from "vitest";
import { fixtureIssue } from "../../fixtures/projects-issues/data";
import { ALL_PROJECTS_CHOICE, NEW_PERSON_CHOICE, NO_PROJECT_CHOICE, UNASSIGNED } from "./constants";
import {
  assigneeChoiceId,
  assigneeChoices,
  assigneeFromChoice,
  assigneeLabel,
  assigneeUpdate,
  assigneeValue,
  countOpen,
  filterIssues,
  filtersActive,
  knownPeople,
  matchesAssignee,
  personValue,
  projectChoiceId,
  projectChoices,
  projectFromChoice,
  projectRefs,
  sameAssignee,
} from "./model";

const issue = (projectId: string | null, number: number, patch: Parameters<typeof fixtureIssue>[2] = {}) => fixtureIssue(projectId, number, patch, 0);

describe("assignees", () => {
  it("reads the assignee of an issue", () => {
    expect(assigneeValue({ assignee: "person", assigneeName: "Dana" })).toEqual({ assignee: "person", name: "Dana" });
    expect(assigneeValue({ assignee: "me", assigneeName: "stale" })).toEqual({ assignee: "me", name: null });
    expect(assigneeValue({ assignee: null, assigneeName: null })).toEqual(UNASSIGNED);
  });

  it("labels each kind of assignee", () => {
    expect(assigneeLabel(UNASSIGNED)).toBe("Unassigned");
    expect(assigneeLabel({ assignee: "me", name: null })).toBe("Me");
    expect(assigneeLabel({ assignee: "claude", name: null })).toBe("Claude");
    expect(assigneeLabel({ assignee: "person", name: "Dana" })).toBe("Dana");
    expect(assigneeLabel({ assignee: "person", name: null })).toBe("Someone");
  });

  it("normalizes typed names and ignores blank ones", () => {
    expect(personValue("  Dana   Scully ")).toEqual({ assignee: "person", name: "Dana Scully" });
    expect(personValue("   ")).toBeNull();
    expect(personValue("x".repeat(200))?.name).toHaveLength(64);
  });

  it("remembers the names already used, once each", () => {
    const issues = [
      issue("a", 1, { assignee: "person", assigneeName: "dana" }),
      issue("a", 2, { assignee: "person", assigneeName: "Alex" }),
      issue(null, 3, { assignee: "person", assigneeName: "Dana" }),
      issue("b", 4, { assignee: "me", assigneeName: "Ignored" }),
    ];
    expect(knownPeople(issues)).toEqual(["Alex", "dana"]);
  });

  it("round-trips dropdown choices", () => {
    for (const value of [UNASSIGNED, { assignee: "me", name: null }, { assignee: "claude", name: null }, { assignee: "person", name: "Dana" }] as const) {
      expect(assigneeFromChoice(assigneeChoiceId(value))).toEqual(value);
    }
    expect(assigneeChoiceId({ assignee: "person", name: null })).toBe(NEW_PERSON_CHOICE);
    expect(assigneeFromChoice(NEW_PERSON_CHOICE)).toBeNull();
  });

  it("offers known people plus the current one and a free-text entry", () => {
    const options = assigneeChoices(["Alex"], { assignee: "person", name: "Dana" });
    expect(options.map((option) => option.label)).toEqual(["Unassigned", "Me", "Claude", "Alex", "Dana", "Someone else…"]);
    expect(assigneeChoices(["Alex"]).map((option) => option.label)).toEqual(["Unassigned", "Me", "Claude", "Alex", "Someone else…"]);
  });

  it("compares and patches assignees", () => {
    expect(sameAssignee({ assignee: "person", name: "A" }, { assignee: "person", name: "B" })).toBe(false);
    expect(sameAssignee({ assignee: "me", name: null }, { assignee: "me", name: null })).toBe(true);
    expect(assigneeUpdate({ assignee: "person", name: "Dana" })).toEqual({ assignee: "person", assigneeName: "Dana" });
    expect(assigneeUpdate({ assignee: "claude", name: null })).toEqual({ assignee: "claude", assigneeName: null });
    expect(assigneeUpdate(UNASSIGNED)).toEqual({ assignee: null, assigneeName: null });
  });
});

describe("filters", () => {
  const issues = [
    issue("mobile", 1, { assignee: "claude" }),
    issue("mobile", 2, { assignee: "me", status: "done" }),
    issue("web", 1, { assignee: "person", assigneeName: "Dana" }),
    issue(null, 1),
  ];

  it("filters by assignee", () => {
    expect(matchesAssignee({ assignee: "person" }, "people")).toBe(true);
    expect(matchesAssignee({ assignee: "me" }, "people")).toBe(false);
    expect(filterIssues(issues, ALL_PROJECTS_CHOICE, "claude").map((item) => item.id)).toEqual(["iss_mobile1"]);
    expect(filterIssues(issues, ALL_PROJECTS_CHOICE, "people").map((item) => item.id)).toEqual(["iss_web1"]);
  });

  it("filters by project, including issues without one", () => {
    expect(filterIssues(issues, "mobile", "all")).toHaveLength(2);
    expect(filterIssues(issues, NO_PROJECT_CHOICE, "all").map((item) => item.id)).toEqual(["iss_standalone1"]);
    expect(filterIssues(issues, ALL_PROJECTS_CHOICE, "all")).toHaveLength(4);
    expect(filterIssues(issues, "mobile", "me")).toHaveLength(1);
  });

  it("knows when filters are on", () => {
    expect(filtersActive(ALL_PROJECTS_CHOICE, "all")).toBe(false);
    expect(filtersActive(NO_PROJECT_CHOICE, "all")).toBe(true);
    expect(filtersActive(ALL_PROJECTS_CHOICE, "me")).toBe(true);
  });

  it("counts open issues", () => {
    expect(countOpen(issues)).toBe(3);
  });
});

describe("projects", () => {
  const projects = projectRefs([
    { id: "web", name: "" },
    { id: "mobile", name: "Mobile" },
  ]);

  it("sorts projects by name, falling back to the id", () => {
    expect(projects).toEqual([
      { id: "mobile", name: "Mobile" },
      { id: "web", name: "web" },
    ]);
  });

  it("lists the projects and No project, optionally All projects first", () => {
    expect(projectChoices(projects).map((option) => option.label)).toEqual(["Mobile", "web", "No project"]);
    expect(projectChoices(projects, true).map((option) => option.id)).toEqual([ALL_PROJECTS_CHOICE, "mobile", "web", NO_PROJECT_CHOICE]);
  });

  it("maps choices to project ids, keeping a project literally named none", () => {
    expect(projectFromChoice(projectChoiceId(null))).toBeNull();
    expect(projectFromChoice(projectChoiceId("none"))).toBe("none");
    expect(projectFromChoice(ALL_PROJECTS_CHOICE)).toBeNull();
  });
});
