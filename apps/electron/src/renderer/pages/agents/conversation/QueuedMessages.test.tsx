import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { QueuedMessages } from "./QueuedMessages";

describe("QueuedMessages", () => {
  it("shows each queued reply with the images it carries", () => {
    const { container } = render(
      <QueuedMessages
        onRemove={vi.fn()}
        messages={[
          {
            id: "q1",
            prompt: "remove this text",
            attachmentIds: ["upl_1"],
            brainContexts: [],
            attachments: [{ key: "k1", name: "shot.png", kind: "image", size: 2048, previewUrl: "data:image/png;base64,AA==" }],
          },
          { id: "q2", prompt: "use chips here", attachmentIds: [], brainContexts: [], attachments: [] },
        ]}
      />,
    );
    expect(screen.getByText("2 replies queued, sent one at a time as each run finishes")).toBeTruthy();
    expect(screen.getByText("remove this text")).toBeTruthy();
    expect(screen.getByText("use chips here")).toBeTruthy();
    expect(container.querySelector('img[src="data:image/png;base64,AA=="]')).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Remove shot\.png/ })).toBeNull();
  });
});
