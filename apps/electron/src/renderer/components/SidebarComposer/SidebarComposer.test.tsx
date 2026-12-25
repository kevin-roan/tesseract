import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { MotionGlobalConfig } from "motion/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { SIDEBAR_COMPOSER_LABELS } from "./labels";
import { SidebarComposer, type SidebarComposerProps, type SidebarComposerSend } from "./SidebarComposer";
import { useProjectSelection } from "./use-project-selection";

MotionGlobalConfig.skipAnimations = true;

const PROJECTS = [{ id: "tesseract", name: "tesseract" }, { id: "alpha", name: "Alpha" }];

function Harness({ online = true, onSend, ...props }: Partial<SidebarComposerProps> & { onSend(request: SidebarComposerSend): void }) {
  const [text, setText] = useState("");
  const [projectId, setProjectId] = useState<string | null>(null);
  return (
    <SidebarComposer
      value={text}
      onChange={setText}
      onSend={onSend}
      online={online}
      projects={PROJECTS}
      projectId={projectId}
      onProjectChange={setProjectId}
      {...props}
    />
  );
}

const input = () => screen.getByRole("textbox", { name: SIDEBAR_COMPOSER_LABELS.placeholder });
const send = () => screen.getByRole("button", { name: SIDEBAR_COMPOSER_LABELS.send }) as HTMLButtonElement;

describe("SidebarComposer", () => {
  it("is disabled offline with the offline tooltip", async () => {
    render(<Harness online={false} onSend={vi.fn()} />);
    fireEvent.change(input(), { target: { value: "hi" } });
    expect(send().disabled).toBe(true);
    fireEvent.pointerEnter(send().parentElement!);
    expect((await screen.findByRole("tooltip")).textContent).toBe(SIDEBAR_COMPOSER_LABELS.offline);
  });

  it("sends the trimmed prompt with the selected project on Enter", async () => {
    const onSend = vi.fn();
    render(<Harness onSend={onSend} />);
    fireEvent.click(screen.getByRole("button", { name: SIDEBAR_COMPOSER_LABELS.projectPillTooltip }));
    const options = await screen.findAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual([SIDEBAR_COMPOSER_LABELS.noProject, "Alpha", "tesseract"]);
    fireEvent.click(options[2] as HTMLElement);
    fireEvent.change(input(), { target: { value: "  build it " } });
    fireEvent.keyDown(input(), { key: "Enter" });
    expect(onSend).toHaveBeenCalledWith({ prompt: "build it", projectId: "tesseract" });
  });

  it("renders provider picker properties and sends to a new window", () => {
    const onSendToWindow = vi.fn();
    render(<Harness onSend={vi.fn()} onSendToWindow={onSendToWindow} properties={<button type="button">Codex · default</button>} />);
    expect(screen.getByRole("button", { name: "Codex · default" })).toBeTruthy();
    fireEvent.change(input(), { target: { value: "ship it" } });
    fireEvent.click(screen.getByRole("button", { name: SIDEBAR_COMPOSER_LABELS.sendToWindow }));
    expect(onSendToWindow).toHaveBeenCalledWith({ prompt: "ship it", projectId: null });
  });

  it("locks input and sending when locked", () => {
    const onSend = vi.fn();
    render(<Harness onSend={onSend} locked="Turn on a provider to start a chat" />);
    expect((input() as HTMLTextAreaElement).readOnly).toBe(true);
    expect(screen.getByText("Turn on a provider to start a chat")).toBeTruthy();
    expect(send().disabled).toBe(true);
  });

  it("inserts newlines on Shift+Enter", () => {
    const onSend = vi.fn();
    render(<Harness onSend={onSend} />);
    fireEvent.change(input(), { target: { value: "x" } });
    fireEvent.keyDown(input(), { key: "Enter", shiftKey: true });
    expect(onSend).not.toHaveBeenCalled();
  });
});

describe("useProjectSelection", () => {
  it("keeps the selection by id and falls back when the project disappears", () => {
    const { result, rerender } = renderHook(({ projects }) => useProjectSelection(projects), { initialProps: { projects: PROJECTS } });
    act(() => result.current[1]("alpha"));
    expect(result.current[0]).toBe("alpha");
    rerender({ projects: [...PROJECTS].reverse() });
    expect(result.current[0]).toBe("alpha");
    rerender({ projects: [{ id: "tesseract", name: "tesseract" }] });
    expect(result.current[0]).toBeNull();
  });
});
