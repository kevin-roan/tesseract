import type { ReactNode } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { CubeIcon, PlusIcon } from "phosphor-react-native";

import { initials } from "@/components/ui/avatar/utils";
import Button from "@/components/ui/button";
import Chip from "@/components/ui/chip";
import CodeBlock from "@/components/ui/code-block";
import Composer from "@/components/ui/composer";
import Confirm from "@/components/ui/confirm";
import EmptyState from "@/components/ui/empty-state";
import Header from "@/components/ui/header";
import ListSection from "@/components/ui/list-section";
import MachineSwitcher, { MachineSheet } from "@/components/ui/machine-switcher";
import Menu from "@/components/ui/menu";
import Notice from "@/components/ui/notice";
import PillTabs from "@/components/ui/pill-tabs";
import Progress from "@/components/ui/progress";
import Row, { SwitchRow } from "@/components/ui/row";
import Screen from "@/components/ui/screen";
import SearchField from "@/components/ui/search-field";
import { closesSheet } from "@/components/ui/sheet/utils";
import Sheet from "@/components/ui/sheet";
import TabBar from "@/components/ui/tab-bar";
import Text from "@/components/ui/text";
import TextField from "@/components/ui/text-field";
import { BannerSpaceProvider, BannerSpaceView } from "@/components/ui/banner";
import ToastHost, { showToast } from "@/components/ui/toast";
import { TabBarSpaceContext } from "@/hooks/use-tab-bar-space";
import { Durations, Timings } from "@/theme";

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const show = (node: ReactNode) => render(<SafeAreaProvider initialMetrics={metrics}>{node}</SafeAreaProvider>);

afterEach(() => jest.useRealTimers());

describe("buttons", () => {
  it("presses, and is inert while loading or disabled", async () => {
    const onPress = jest.fn();
    const { rerender } = await render(<Button label="Save" icon={PlusIcon} onPress={onPress} />);
    await fireEvent.press(screen.getByRole("button", { name: "Save" }));
    expect(onPress).toHaveBeenCalledTimes(1);
    await rerender(<Button label="Save" loading onPress={onPress} />);
    expect(screen.getByRole("button", { busy: true, disabled: true })).toBeOnTheScreen();
    await rerender(<Button label="Save" disabled onPress={onPress} />);
    await fireEvent.press(screen.getByRole("button", { name: "Save" }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("selects and removes a chip", async () => {
    const onPress = jest.fn();
    const onRemove = jest.fn();
    await render(<Chip label="web" selected onPress={onPress} />);
    await fireEvent.press(screen.getByRole("button", { name: "web", selected: true }));
    expect(onPress).toHaveBeenCalled();
    await render(<Chip label="shot.png" onRemove={onRemove} />);
    await fireEvent.press(screen.getByRole("button", { name: "Remove shot.png" }));
    expect(onRemove).toHaveBeenCalled();
  });

  it("switches pill tabs", async () => {
    const onChange = jest.fn();
    await render(<PillTabs options={[{ value: "all", label: "All", count: 4 }, { value: "idle", label: "Idle" }]} value="all" onChange={onChange} />);
    expect(screen.getByRole("tab", { name: "All", selected: true })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("tab", { name: "Idle" }));
    expect(onChange).toHaveBeenCalledWith("idle");
  });
});

describe("rows and sections", () => {
  it("reads a row as one label and presses it", async () => {
    const onPress = jest.fn();
    await render(<Row title="Files" subtitle="12 items" meta="2m" value="On" chevron onPress={onPress} />);
    await fireEvent.press(screen.getByRole("button", { name: "Files, 12 items, On, 2m" }));
    expect(onPress).toHaveBeenCalled();
  });

  it("is not a button without a handler", async () => {
    await render(<Row title="Static" />);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("toggles a switch row", async () => {
    const onValueChange = jest.fn();
    await render(<SwitchRow title="Live Activity" value={false} onValueChange={onValueChange} />);
    await fireEvent(screen.getByLabelText("Live Activity"), "valueChange", true);
    expect(onValueChange).toHaveBeenCalledWith(true);
  });

  it("shows loading, then empty, then rows", async () => {
    const onAction = jest.fn();
    const { rerender } = await render(<ListSection title="Runs" loading empty="Nothing here" />);
    expect(screen.getByRole("progressbar", { name: "Loading" })).toBeOnTheScreen();
    await rerender(<ListSection title="Runs" empty="Nothing here" actionLabel="Add" onAction={onAction} />);
    expect(screen.getByText("Nothing here")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Add" }));
    expect(onAction).toHaveBeenCalled();
    await rerender(
      <ListSection title="Runs" empty="Nothing here">
        <Row title="One" />
      </ListSection>,
    );
    expect(screen.queryByText("Nothing here")).toBeNull();
    expect(screen.getByText("One")).toBeOnTheScreen();
  });
});

describe("feedback", () => {
  it("wires notices and empty states", async () => {
    const retry = jest.fn();
    const dismiss = jest.fn();
    await render(<Notice tone="danger" message="Offline" actionLabel="Retry" onAction={retry} onDismiss={dismiss} />);
    await fireEvent.press(screen.getByRole("button", { name: "Retry" }));
    await fireEvent.press(screen.getByRole("button", { name: "Dismiss" }));
    expect(retry).toHaveBeenCalled();
    expect(dismiss).toHaveBeenCalled();
    const add = jest.fn();
    await render(<EmptyState icon={CubeIcon} title="No projects" actionLabel="Add" onAction={add} />);
    await fireEvent.press(screen.getByRole("button", { name: "Add" }));
    expect(add).toHaveBeenCalled();
  });

  it("clamps progress", async () => {
    await render(<Progress value={1.4} label="Disk" />);
    expect(screen.getByRole("progressbar", { name: "Disk" })).toHaveAccessibilityValue({ min: 0, max: 100, now: 100 });
  });

  it("shows the latest toast and drops it on its own", async () => {
    jest.useFakeTimers();
    await show(<ToastHost />);
    expect(screen.queryByTestId("toast")).toBeNull();
    await act(async () => showToast({ message: "First" }));
    await act(async () => showToast({ message: "Saved", tone: "success" }));
    expect(screen.getByText("Saved")).toBeOnTheScreen();
    expect(screen.queryByText("First")).toBeNull();
    await act(async () => jest.advanceTimersByTime(Timings.toast));
    expect(screen.queryByTestId("toast")).toBeNull();
  });

  it("makes room for a toast and takes the height back after", async () => {
    jest.useFakeTimers();
    await show(
      <BannerSpaceProvider>
        <BannerSpaceView>{null}</BannerSpaceView>
        <ToastHost />
      </BannerSpaceProvider>,
    );
    const settle = () => act(async () => jest.advanceTimersByTime(Timings.bannerSlide * 2));
    await act(async () => showToast({ message: "Saved" }));
    await fireEvent(screen.getByTestId("toast"), "layout", { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 81 } } });
    await settle();
    expect(screen.getByTestId("banner-space")).toHaveAnimatedStyle({ paddingTop: 81 - metrics.insets.top });
    await act(async () => jest.advanceTimersByTime(Timings.toast));
    await settle();
    expect(screen.getByTestId("banner-space")).toHaveAnimatedStyle({ paddingTop: 0 });
  });
});

describe("fields", () => {
  it("shows the error over the hint and reveals a secret", async () => {
    await render(<TextField label="Token" hint="From the link" error="Required" secret value="abc" onChangeText={jest.fn()} />);
    expect(screen.getByText("Required")).toBeOnTheScreen();
    expect(screen.queryByText("From the link")).toBeNull();
    expect(screen.getByLabelText("Token")).toHaveProp("secureTextEntry", true);
    await fireEvent.press(screen.getByRole("button", { name: "Show" }));
    expect(screen.getByLabelText("Token")).toHaveProp("secureTextEntry", false);
  });

  it("clears a search", async () => {
    const onChangeText = jest.fn();
    await render(<SearchField value="abc" onChangeText={onChangeText} />);
    await fireEvent.press(screen.getByRole("button", { name: "Clear search" }));
    expect(onChangeText).toHaveBeenCalledWith("");
  });

  it("sends from the composer and offers stop while the draft is empty", async () => {
    const onSend = jest.fn();
    const onStop = jest.fn();
    const props = { onChangeText: jest.fn(), placeholder: "Ask", onSend };
    const { rerender } = await render(<Composer {...props} value="hi" canSend />);
    await fireEvent.press(screen.getByRole("button", { name: "Send" }));
    expect(onSend).toHaveBeenCalled();
    await rerender(<Composer {...props} value="" canSend={false} onStop={onStop} />);
    await fireEvent.press(screen.getByRole("button", { name: "Stop" }));
    expect(onStop).toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Send" })).toBeNull();
  });

  it("shows code with a copy button", async () => {
    await render(<CodeBlock code="bun install" />);
    expect(screen.getByText("bun install")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Copy code" })).toBeOnTheScreen();
  });
});

describe("sheets", () => {
  it("closes on a long or a fast drag only", () => {
    expect(closesSheet(20, 100)).toBe(false);
    expect(closesSheet(120, 0)).toBe(true);
    expect(closesSheet(10, 1200)).toBe(true);
  });

  it("stays mounted until it has slid away", async () => {
    jest.useFakeTimers();
    const onClose = jest.fn();
    const sheet = (visible: boolean) => (
      <SafeAreaProvider initialMetrics={metrics}>
        <Sheet visible={visible} onClose={onClose} title="Options">
          <Text>Body</Text>
        </Sheet>
      </SafeAreaProvider>
    );
    const { rerender } = await render(sheet(true));
    await fireEvent.press(screen.getAllByRole("button", { name: "Close" })[0]);
    expect(onClose).toHaveBeenCalled();
    await rerender(sheet(false));
    expect(screen.getByText("Body")).toBeOnTheScreen();
    await act(async () => jest.advanceTimersByTime(Durations.slow));
    expect(screen.queryByText("Body")).toBeNull();
  });

  it("runs a menu item's own press only once the sheet is gone", async () => {
    jest.useFakeTimers();
    const onSelect = jest.fn();
    const onPress = jest.fn();
    const onClose = jest.fn();
    await show(<Menu visible items={[{ id: "rename", label: "Rename", onPress }]} onSelect={onSelect} onClose={onClose} />);
    await fireEvent.press(screen.getByRole("button", { name: "Rename" }));
    expect(onSelect).toHaveBeenCalledWith("rename");
    expect(onClose).toHaveBeenCalled();
    expect(onPress).not.toHaveBeenCalled();
  });

  it("confirms and cancels", async () => {
    const onConfirm = jest.fn();
    const onCancel = jest.fn();
    await show(<Confirm visible title="Delete?" message="Gone for good." confirmLabel="Delete" destructive onConfirm={onConfirm} onCancel={onCancel} />);
    await fireEvent.press(screen.getByRole("button", { name: "Delete" }));
    await fireEvent.press(screen.getByRole("button", { name: "Cancel" }));
    expect(onConfirm).toHaveBeenCalled();
    expect(onCancel).toHaveBeenCalled();
  });
});

describe("chrome", () => {
  it("goes back and runs header actions", async () => {
    const onBack = jest.fn();
    const add = jest.fn();
    await render(<Header title="Project" subtitle="main" tone="success" onBack={onBack} actions={[{ id: "add", icon: PlusIcon, label: "Add", onPress: add }]} />);
    await fireEvent.press(screen.getByRole("button", { name: "Back" }));
    await fireEvent.press(screen.getByRole("button", { name: "Add" }));
    expect(onBack).toHaveBeenCalled();
    expect(add).toHaveBeenCalled();
  });

  it("pads the bottom safe area only outside the tabs", async () => {
    const { rerender } = await show(
      <Screen testID="screen">
        <Text>Body</Text>
      </Screen>,
    );
    expect(screen.getByTestId("screen")).toHaveStyle({ paddingTop: 47, paddingBottom: 34 });
    await rerender(
      <SafeAreaProvider initialMetrics={metrics}>
        <TabBarSpaceContext.Provider value={86}>
          <Screen testID="screen">
            <Text>Body</Text>
          </Screen>
        </TabBarSpaceContext.Provider>
      </SafeAreaProvider>,
    );
    expect(screen.getByTestId("screen")).toHaveStyle({ paddingBottom: 0 });
  });

  it("marks the focused tab and an unread one", async () => {
    const onPress = jest.fn();
    await show(
      <TabBar
        items={[
          { key: "index", label: "Chats", icon: CubeIcon, focused: true, badge: true, onPress: jest.fn() },
          { key: "projects", label: "Projects", icon: CubeIcon, focused: false, onPress },
        ]}
      />,
    );
    expect(screen.getByRole("tab", { name: "Chats, unread", selected: true })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("tab", { name: "Projects" }));
    expect(onPress).toHaveBeenCalled();
  });

  it("opens, switches and adds machines", async () => {
    const open = jest.fn();
    await render(<MachineSwitcher name="Studio" tone="success" statusLabel="Online" badge="Sandbox" onPress={open} />);
    await fireEvent.press(screen.getByRole("button", { name: "Studio, Sandbox, Online" }));
    expect(open).toHaveBeenCalled();
    const handlers = { onSelect: jest.fn(), onAdd: jest.fn(), onMore: jest.fn(), onClose: jest.fn() };
    await show(<MachineSheet visible machines={[{ id: "a", name: "Studio", tone: "success", selected: true }]} {...handlers} />);
    await fireEvent.press(screen.getByTestId("machine-sheet-a"));
    await fireEvent.press(screen.getByRole("button", { name: "Options for Studio" }));
    await fireEvent.press(screen.getByTestId("machine-sheet-add"));
    expect(handlers.onSelect).toHaveBeenCalledWith("a");
    expect(handlers.onMore).toHaveBeenCalledWith("a");
    expect(handlers.onAdd).toHaveBeenCalled();
  });

  it("takes initials from the first and last word", () => {
    expect(initials("Ada King Lovelace")).toBe("AL");
    expect(initials("studio")).toBe("S");
    expect(initials("  ")).toBe("");
  });
});
