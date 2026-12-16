import { fireEvent, screen, waitFor } from "@testing-library/react";
import { MotionGlobalConfig } from "motion/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { overrideIpcFixtures } from "../../../fixtures";
import { renderWithProviders } from "../../../test/render";
import { CreateProjectDialog } from "./CreateProjectDialog";

const runtime = vi.hoisted(() => ({ host: true, direct: true }));

vi.mock("../../../app/connection/use-machine-runtime", () => ({
  machineRuntime: () => "host",
  useHostRuntime: () => runtime.host,
  useActiveDirect: () => runtime.direct,
}));

MotionGlobalConfig.skipAnimations = true;
let restore: (() => void) | null = null;

afterEach(() => {
  restore?.();
  restore = null;
  Object.assign(runtime, { host: true, direct: true });
});

const open = () => renderWithProviders(<CreateProjectDialog open onClose={vi.fn()} onCreated={vi.fn()} />);

describe("CreateProjectDialog on direct access", () => {
  it("opens a folder picked in the native dialog", async () => {
    restore = overrideIpcFixtures({ files: { pickFolder: () => "/home/me/app" } });
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Browse…" }));
    await waitFor(() => expect(screen.getByDisplayValue("/home/me/app")).toBeTruthy());
    expect(screen.queryByRole("button", { name: "Confidential" })).toBeNull();
  });

  it("asks for a folder and for a Git URL", async () => {
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Open" }));
    expect(await screen.findByText("Choose a folder")).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: "Clone" }));
    expect(await screen.findByLabelText("Git URL")).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: "Create" }));
    await waitFor(() => expect(screen.queryByLabelText("Git URL")).toBeNull());
  });

  it("keeps the sandbox form unchanged", async () => {
    Object.assign(runtime, { host: false, direct: false });
    open();
    expect(await screen.findByLabelText("Git URL (optional)")).toBeTruthy();
    expect(screen.queryByRole("radio", { name: "Open folder" })).toBeNull();
  });
});
