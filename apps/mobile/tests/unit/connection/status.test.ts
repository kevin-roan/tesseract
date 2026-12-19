import { connectionProblem, nextPhase } from "@/features/connection/utils/status";

describe("connectionProblem", () => {
  it("puts no internet first", () => {
    expect(connectionProblem({ online: false, link: "open", issue: null })).toBe("offline");
    expect(connectionProblem({ online: false, link: "connecting", issue: null })).toBe("offline");
  });

  it("reports a link that is not open as reconnecting", () => {
    expect(connectionProblem({ online: true, link: "connecting", issue: null })).toBe("reconnecting");
    expect(connectionProblem({ online: true, link: "closed", issue: null })).toBe("reconnecting");
    expect(connectionProblem({ online: true, link: "open", issue: null })).toBeNull();
  });

  it("stays quiet without a computer or with a rejected pairing", () => {
    expect(connectionProblem({ online: false, link: "idle", issue: null })).toBeNull();
    expect(connectionProblem({ online: true, link: "closed", issue: "unauthorized" })).toBeNull();
  });
});

describe("nextPhase", () => {
  it("waits out the grace period before showing a problem", () => {
    expect(nextPhase(null, "offline")).toBeNull();
  });

  it("switches between problems at once and turns green when they clear", () => {
    expect(nextPhase("offline", "reconnecting")).toBe("reconnecting");
    expect(nextPhase("reconnecting", null)).toBe("connected");
    expect(nextPhase("connected", "reconnecting")).toBe("reconnecting");
    expect(nextPhase("connected", null)).toBe("connected");
    expect(nextPhase(null, null)).toBeNull();
  });
});
