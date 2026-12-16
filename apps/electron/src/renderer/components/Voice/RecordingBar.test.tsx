import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RecordingBar } from "./RecordingBar";

const levels = [0.1, 0.5, 1];

describe("RecordingBar", () => {
  it("cancels or finishes a recording", () => {
    const onCancel = vi.fn();
    const onFinish = vi.fn();
    render(<RecordingBar phase="recording" levels={levels} elapsedLabel="0:03" onCancel={onCancel} onFinish={onFinish} onRetry={vi.fn()} />);
    expect(screen.getByText("0:03")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancel recording" }));
    fireEvent.click(screen.getByRole("button", { name: "Finish recording" }));
    expect(onCancel).toHaveBeenCalledOnce();
    expect(onFinish).toHaveBeenCalledOnce();
  });

  it("shows progress while transcribing and a retry after a failure", () => {
    const onRetry = vi.fn();
    const { rerender } = render(<RecordingBar phase="transcribing" levels={levels} elapsedLabel="0:03" onCancel={vi.fn()} onFinish={vi.fn()} onRetry={onRetry} />);
    expect(screen.getByRole("progressbar", { name: "Transcribing…" })).toBeTruthy();
    rerender(<RecordingBar phase="failed" levels={levels} elapsedLabel="0:03" error="engine down" onCancel={vi.fn()} onFinish={vi.fn()} onRetry={onRetry} />);
    expect(screen.getByText("engine down")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Retry transcription" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});
