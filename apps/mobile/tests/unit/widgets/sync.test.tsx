import { AppState, type AppStateStatus } from "react-native";
import { act, renderHook } from "@testing-library/react-native";

import { useWidgetReset } from "@/features/widgets/hooks/use-widget-reset";
import { useWidgetSync } from "@/features/widgets/hooks/use-widget-sync";
import { WIDGET_WRITE_THROTTLE_MS } from "@/features/widgets/utils/constants";
import { widgetPalettes } from "@/features/widgets/utils/palette";
import { widgetSnapshot } from "@/features/widgets/utils/snapshot";
import type { WidgetSnapshot } from "@/modules/tesseract-island";

import { __reset, setWidgetSnapshot } from "../../mocks/tesseract-island";

const palettes = widgetPalettes({ appearance: "dark", darkTheme: "graphite", lightTheme: "one-light" });
const snapshot = (machine: string) => widgetSnapshot({ machine, palettes });
const machines = () => setWidgetSnapshot.mock.calls.map(([written]) => written?.machine);

let changeState: (status: AppStateStatus) => void = () => undefined;

beforeEach(() => {
  jest.useFakeTimers();
  __reset();
  jest.spyOn(AppState, "addEventListener").mockImplementation((_type, listener) => {
    changeState = listener;
    return { remove: jest.fn() } as never;
  });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const advance = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

describe("useWidgetSync", () => {
  it("writes the first snapshot at once and later ones together", async () => {
    const { rerender } = await renderHook(({ value }: { value: WidgetSnapshot | null }) => useWidgetSync(value), { initialProps: { value: null as WidgetSnapshot | null } });
    await advance(1);
    expect(setWidgetSnapshot).not.toHaveBeenCalled();
    await rerender({ value: snapshot("one") });
    await advance(1);
    await rerender({ value: snapshot("two") });
    await rerender({ value: snapshot("three") });
    await advance(10);
    expect(machines()).toEqual(["one"]);
    await advance(WIDGET_WRITE_THROTTLE_MS);
    expect(machines()).toEqual(["one", "three"]);
    await rerender({ value: snapshot("three") });
    await advance(WIDGET_WRITE_THROTTLE_MS * 2);
    expect(machines()).toEqual(["one", "three"]);
  });

  it("writes the latest one when the app goes to the background", async () => {
    const { rerender } = await renderHook(({ value }: { value: WidgetSnapshot }) => useWidgetSync(value), { initialProps: { value: snapshot("one") } });
    await advance(1);
    await rerender({ value: snapshot("two") });
    await act(async () => changeState("background"));
    expect(machines()).toEqual(["one", "two"]);
  });
});

it("empties the widgets once nothing is paired", async () => {
  const { rerender } = await renderHook(({ unpaired }: { unpaired: boolean }) => useWidgetReset(unpaired), { initialProps: { unpaired: false } });
  expect(setWidgetSnapshot).not.toHaveBeenCalled();
  await rerender({ unpaired: true });
  expect(setWidgetSnapshot).toHaveBeenCalledWith(null);
});
