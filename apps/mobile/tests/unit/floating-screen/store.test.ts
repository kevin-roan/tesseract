import { selectFloats, useFloatingScreenStore } from "@/features/floating-screen/store/floating-screen-store";
import { DEFAULT_BUBBLE_DOCK } from "@/features/floating-screen/utils/constants";
import { listStorage } from "@/features/sandbox/store/list-storage";

const TARGET = { sandboxId: "sbx_a", source: "screen:1:0", name: "Screen 1", control: false };
const KEY = "tesseract.floating-screen";
const store = () => useFloatingScreenStore.getState();

beforeEach(() => useFloatingScreenStore.setState({ target: null, open: false, frame: null, dock: DEFAULT_BUBBLE_DOCK }));

describe("floating screen store", () => {
  it("floats, minimizes, restores and closes", () => {
    store().restore();
    expect(store().open).toBe(false);
    store().float(TARGET);
    expect(store()).toMatchObject({ target: TARGET, open: true });
    expect(selectFloats("sbx_a", TARGET.source)(store())).toBe(true);
    expect(selectFloats("sbx_b", TARGET.source)(store())).toBe(false);
    store().minimize();
    expect(store()).toMatchObject({ target: TARGET, open: false });
    store().restore();
    expect(store().open).toBe(true);
    store().close();
    expect(store()).toMatchObject({ target: null, open: false });
  });

  it("saves where things sit, never the session, and drops broken values", async () => {
    store().float(TARGET);
    store().setFrame({ x: 1, y: 2, width: 300 });
    store().setDock({ edge: "right", offset: 1 });
    const saved = JSON.parse(String(await listStorage.getItem(KEY)));
    expect(saved.state).toEqual({ frame: { x: 1, y: 2, width: 300 }, dock: { edge: "right", offset: 1 } });

    useFloatingScreenStore.setState({ frame: null, dock: DEFAULT_BUBBLE_DOCK });
    await listStorage.setItem(KEY, JSON.stringify({ state: { frame: { x: "1" }, dock: { edge: "middle", offset: 0 } }, version: 0 }));
    await useFloatingScreenStore.persist.rehydrate();
    expect(store()).toMatchObject({ frame: null, dock: DEFAULT_BUBBLE_DOCK });
  });
});
