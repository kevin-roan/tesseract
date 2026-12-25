import { fireEvent, screen } from "@testing-library/react";
import type { ClaudeSession } from "@tesseract/protocol";
import { sampleAgentRun, sampleClaudeSession } from "@tesseract/protocol/fixtures";
import { describe, expect, it, vi } from "vitest";
import { resetChatRange } from "../../../../features/agents/chat-range";
import { renderTab } from "../kit/testing";
import { ConversationsTab } from "./ConversationsTab";

const navigate = vi.fn();

vi.mock("../../../../app/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useNavigateTo: () => navigate,
}));

const session = (patch: Partial<ClaudeSession>): ClaudeSession => ({
  ...sampleClaudeSession,
  projectId: "tesseract",
  startedAt: new Date().toISOString(),
  ...patch,
});

describe("ConversationsTab", () => {
  it("shows the zero count and empty label", () => {
    renderTab(<ConversationsTab projectId="tesseract" sessions={[]} runs={[]} />);
    expect(screen.getByText("No chats about this project yet.")).toBeTruthy();
    expect(screen.getByText("0")).toBeTruthy();
    expect(screen.getByRole("button", { name: "New chat" })).toBeTruthy();
  });

  it("keeps chats older than a month behind the history toggle", () => {
    renderTab(<ConversationsTab projectId="tesseract" sessions={[session({ title: "Old work", startedAt: "2020-01-01T00:00:00.000Z", active: false })]} runs={[]} />);
    expect(screen.queryByText("Old work")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show all chats" }));
    expect(screen.getByText("Old work")).toBeTruthy();
    resetChatRange();
  });

  it("renders sessions with run states and an open action on every row", () => {
    renderTab(
      <ConversationsTab
        projectId="tesseract"
        sessions={[
          session({ sessionId: "s1", title: "Fix the  build", agentRunId: "r1", terminalId: null }),
          session({ sessionId: "s2", title: null, agentRunId: null, terminalId: null, active: false }),
        ]}
        runs={[{ ...sampleAgentRun, id: "r1", state: "running" }]}
      />,
    );
    expect(screen.getByText("Fix the build")).toBeTruthy();
    expect(screen.getByText("Untitled chat")).toBeTruthy();
    expect(screen.getByRole("status", { name: "Working" })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Open chat" })).toHaveLength(2);
    fireEvent.click(screen.getAllByRole("button", { name: "Open chat" })[1]!);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(navigate).toHaveBeenCalledWith("agents", { session: expect.objectContaining({ sessionId: "s2" }) });
  });
});
