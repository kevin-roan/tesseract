import type { Verdict } from "@tesseract/protocol";
import { sampleVerdict } from "@tesseract/protocol/fixtures";
import { fireEvent, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { AGENT_MODEL_PICKER_LABELS } from "../../features/agents/labels";
import { renderWithProviders } from "../../test/render";
import { VerdictCard } from "./VerdictCard";

function renderCard(expanded: boolean, verdict: Verdict = sampleVerdict) {
  const handlers = { onToggle: vi.fn(), onOpenChat: vi.fn(), onRunNow: vi.fn(), onCancel: vi.fn(), onChooseAgent: vi.fn(), onEdit: vi.fn(), onDelete: vi.fn() };
  renderWithProviders(
    <MemoryRouter>
      <VerdictCard verdict={verdict} expanded={expanded} focused={false} {...handlers} />
    </MemoryRouter>,
  );
  return handlers;
}

describe("VerdictCard", () => {
  it("shows only the basics while collapsed, naming the chat that needs you", () => {
    const { onToggle } = renderCard(false);
    expect(screen.getByText("Notifications are missing +1")).toBeTruthy();
    expect(screen.queryByText("Fixed the context menu.")).toBeNull();
    expect(screen.queryByText("Then")).toBeNull();
    fireEvent.click(screen.getByRole("button", { expanded: false }));
    expect(onToggle).toHaveBeenCalledWith(sampleVerdict.id);
  });

  it("lists the chats and actions once expanded", () => {
    const { onOpenChat } = renderCard(true);
    expect(screen.getByText("Fixed the context menu.")).toBeTruthy();
    expect(screen.getByText("Then")).toBeTruthy();
    fireEvent.click(screen.getByText("Notifications are missing"));
    expect(onOpenChat).toHaveBeenCalledWith("run_3c9e5g7i1k");
  });

  it("switches the agent of a prompt while watching, and only names it afterwards", () => {
    const actions = [{ kind: "prompt" as const, prompt: "Ship it", agent: "claude" as const }];
    const watching = { ...sampleVerdict, state: "watching" as const, actions, actionResults: [] };
    const { onChooseAgent } = renderCard(true, watching);
    expect(screen.getByText("Ask Claude · Ship it")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: AGENT_MODEL_PICKER_LABELS.picker }));
    fireEvent.click(screen.getByRole("button", { name: "OpenCode" }));
    fireEvent.click(screen.getByRole("option", { name: /Default/ }));
    expect(onChooseAgent).toHaveBeenCalledWith(watching, 0, { agent: "opencode", providerId: "opencode" });
  });

  it("offers no agents once the verdict is done", () => {
    renderCard(true, { ...sampleVerdict, state: "done", actions: [{ kind: "prompt", prompt: "Ship it", agent: "opencode" }], actionResults: [] });
    expect(screen.getByText("Ask OpenCode · Ship it")).toBeTruthy();
    expect(screen.queryByRole("button", { name: AGENT_MODEL_PICKER_LABELS.picker })).toBeNull();
  });
});
