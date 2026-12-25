import { fireEvent, render, screen } from "@testing-library/react-native";
import { sampleAgentRun } from "@tesseract/protocol/fixtures";

import LimitNotice from "@/features/sandbox/components/limit-notice";

const mockMutate = jest.fn();
jest.mock("@/features/sandbox/hooks/use-sandbox-mutations", () => ({
  useAutoResumeAgentRun: () => ({ mutate: mockMutate, isPending: false, error: null }),
}));

const inMinutes = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();
const run = { ...sampleAgentRun, state: "failed" as const, limitResetsAt: inMinutes(90), autoResumeAt: inMinutes(90) };

describe("LimitNotice", () => {
  beforeEach(() => mockMutate.mockClear());

  it("counts down and can stop waiting", async () => {
    await render(<LimitNotice run={run} runs={[run]} />);
    expect(screen.getByText(/^This chat continues by itself at .+, in 1h/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Don't continue" }));
    expect(mockMutate).toHaveBeenCalledWith({ runId: run.id, enabled: false });
  });

  it("offers to continue after the reset, and nothing once the chat went on", async () => {
    const past = { ...run, limitResetsAt: inMinutes(-5), autoResumeAt: null };
    const view = await render(<LimitNotice run={past} runs={[past]} />);
    await fireEvent.press(screen.getByRole("button", { name: "Continue now" }));
    expect(mockMutate).toHaveBeenCalledWith({ runId: run.id, enabled: true });
    await view.rerender(<LimitNotice run={past} runs={[past, { ...run, id: "run_next", resumedSessionId: run.sessionId, startedAt: inMinutes(0) }]} />);
    expect(screen.queryByTestId("limit-notice")).toBeNull();
  });
});
