import { accessButton, FLOATING_SCREEN_COPY } from "@/features/floating-screen/utils/content";
import { pictureAspect, screenCover } from "@/features/floating-screen/utils/session";

describe("accessButton", () => {
  const toggle = { value: "view", pending: false, canControl: true, note: null } as const;

  it("asks for control, cancels the wait and gives control back", () => {
    expect(accessButton(toggle)).toMatchObject({ label: FLOATING_SCREEN_COPY.askControl, active: false, disabled: false });
    expect(accessButton({ ...toggle, value: "control", pending: true })).toMatchObject({ label: FLOATING_SCREEN_COPY.cancelControl, disabled: false });
    expect(accessButton({ ...toggle, value: "control" })).toMatchObject({ label: FLOATING_SCREEN_COPY.viewOnly, active: true });
  });

  it("is off with the reason when the computer takes no input", () => {
    expect(accessButton({ ...toggle, canControl: false, note: "No input here" })).toMatchObject({ label: "No input here", disabled: true });
  });
});

describe("screenCover", () => {
  const badge = { label: "Disconnected", tone: "danger" } as const;
  const page = { url: "http://host/ui/desktop", error: null, connection: "connected" } as const;

  it("covers the picture only while loading or stopped", () => {
    expect(screenCover({ page, ended: false, note: null, badge })).toBeNull();
    expect(screenCover({ page: { ...page, url: null, connection: "loading" }, ended: false, note: null, badge })).toEqual({ kind: "loading" });
    expect(screenCover({ page, ended: true, note: "Denied there", badge })).toEqual({ kind: "stopped", message: "Denied there" });
    expect(screenCover({ page: { ...page, connection: "disconnected" }, ended: false, note: null, badge })).toEqual({ kind: "stopped", message: "Disconnected" });
  });
});

it("reads the picture's shape", () => {
  expect(pictureAspect({ width: 1600, height: 1000 })).toBe(1.6);
  expect(pictureAspect({ width: null, height: 1000 })).toBeNull();
  expect(pictureAspect({ width: 1600, height: 0 })).toBeNull();
  expect(pictureAspect(null)).toBeNull();
});
