import { act, renderHook, waitFor } from "@testing-library/react-native";
import { TesseractClient } from "@tesseract/client";

import { useRunChanges } from "@/features/sandbox/hooks/use-run-changes";

import { createTestQueryClient, createWrapper, resetSandboxState, seedActiveSandbox } from "../helpers";

jest.mock("@tesseract/client", () => ({ ...jest.requireActual("@tesseract/client"), TesseractClient: jest.fn() }));
jest.mock("expo-router", () => ({ useIsFocused: () => true }));

const PATCH = ["diff --git a/a.ts b/a.ts", "--- a/a.ts", "+++ b/a.ts", "@@ -1 +1 @@", "-old", "+new", ""].join("\n");
const fake = { getAgentRunChanges: jest.fn(), getProjectGit: jest.fn() };

beforeEach(() => {
  resetSandboxState();
  seedActiveSandbox();
  fake.getAgentRunChanges.mockReset().mockResolvedValue({ patch: PATCH, truncated: false });
  fake.getProjectGit.mockReset();
  (TesseractClient as unknown as jest.Mock).mockReset().mockImplementation(() => fake);
});

describe("useRunChanges", () => {
  it("shows the diff of this chat, not the project's uncommitted files", async () => {
    const { result } = await renderHook(() => useRunChanges("run_1", true, false), { wrapper: createWrapper(createTestQueryClient()) });
    await waitFor(() => expect(result.current.count).toBe(1));
    expect(fake.getAgentRunChanges).toHaveBeenCalledWith("run_1", expect.anything());
    expect(fake.getProjectGit).not.toHaveBeenCalled();
    expect(result.current.rows.map((row) => row.type)).toEqual(["file", "hunk", "line", "line"]);

    await act(async () => result.current.toggle("a.ts"));
    expect(result.current.rows.map((row) => row.type)).toEqual(["file"]);
  });

  it("reads the diff again when the run ends", async () => {
    const { result, rerender } = await renderHook(({ running }: { running: boolean }) => useRunChanges("run_1", true, running), {
      wrapper: createWrapper(createTestQueryClient()),
      initialProps: { running: true },
    });
    await waitFor(() => expect(result.current.count).toBe(1));
    await rerender({ running: false });
    await waitFor(() => expect(fake.getAgentRunChanges).toHaveBeenCalledTimes(2));
  });

  it("stays idle for a chat without a project", async () => {
    await renderHook(() => useRunChanges("run_1", false, false), { wrapper: createWrapper(createTestQueryClient()) });
    expect(fake.getAgentRunChanges).not.toHaveBeenCalled();
  });
});
