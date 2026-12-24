import { fireEvent, screen, within } from "@testing-library/react";
import { useState } from "react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { DialogShell } from "../../../components/DialogShell";
import { AGENT_MODEL_PICKER_LABELS } from "../../../features/agents/labels";
import type { ActionDraft } from "../../../features/verdicts/types";
import { renderWithProviders } from "../../../test/render";
import { ActionDraftRow } from "./ActionDraftRow";

const prompt: ActionDraft = { key: "a", kind: "prompt", prompt: "build the app", mode: "bypassPermissions", choice: null };

function Row({ onPatch }: { onPatch(patch: Partial<ActionDraft>): void }) {
  const [draft, setDraft] = useState(prompt);
  const patch = (_key: string, change: Partial<ActionDraft>) => {
    onPatch(change);
    setDraft((current) => ({ ...current, ...change }) as ActionDraft);
  };
  return <ActionDraftRow draft={draft} index={0} count={1} project={null} suggestions={[]} onPatch={patch} onMove={vi.fn()} onRemove={vi.fn()} />;
}

describe("ActionDraftRow", () => {
  it("names the provider of an agent step and lets another one be picked inside the dialog", async () => {
    const onPatch = vi.fn();
    renderWithProviders(
      <MemoryRouter>
        <DialogShell title="New verdict" onClose={vi.fn()}>
          <Row onPatch={onPatch} />
        </DialogShell>
      </MemoryRouter>,
    );
    const trigger = await screen.findByRole("button", { name: AGENT_MODEL_PICKER_LABELS.picker });
    expect(trigger.textContent).toBe("Claude · Default model");
    fireEvent.click(trigger);
    const picker = await screen.findByRole("dialog", { name: AGENT_MODEL_PICKER_LABELS.picker });
    fireEvent.click(within(picker).getByRole("button", { name: "OpenCode" }));
    fireEvent.click(await within(picker).findByRole("option", { name: "opencode/big-pickle" }));
    expect(onPatch).toHaveBeenCalledWith({ choice: { providerId: "opencode", agent: "opencode", model: "opencode/big-pickle", effort: "" } });
    expect(trigger.textContent).toBe("OpenCode · opencode/big-pickle");
  });
});
