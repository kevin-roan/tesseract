import { fireEvent, render, screen } from "@testing-library/react-native";

import ProcessSheet, { type ProcessSheetProps } from "@/features/machines/components/process-sheet";

const props = (overrides: Partial<ProcessSheetProps> = {}): ProcessSheetProps => ({
  visible: true,
  title: "dev",
  command: "bun run dev",
  meta: "port 3000",
  lines: [],
  error: null,
  siteLabel: ":3000",
  stopping: false,
  fixing: false,
  onSite: undefined,
  onProject: undefined,
  onFix: undefined,
  onStop: undefined,
  onClose: jest.fn(),
  onDismissed: jest.fn(),
  ...overrides,
});

describe("ProcessSheet", () => {
  it("shows the command and log, and only the actions that apply", async () => {
    const onStop = jest.fn();
    const onSite = jest.fn();
    await render(<ProcessSheet {...props({ onStop, onSite })} />);
    expect(screen.getByText("bun run dev")).toBeOnTheScreen();
    expect(screen.getByText("No output yet.")).toBeOnTheScreen();
    expect(screen.queryByText("Fix with AI")).toBeNull();
    await fireEvent.press(screen.getByText("Stop"));
    await fireEvent.press(screen.getByText("Open :3000"));
    expect(onStop).toHaveBeenCalled();
    expect(onSite).toHaveBeenCalled();
  });
});
