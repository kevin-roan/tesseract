import type { ReactNode } from "react";
import { act, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react-native";
import type { PanGesture } from "react-native-gesture-handler";
import { fireGestureHandler, getByGestureTestId } from "react-native-gesture-handler/jest-utils";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { sampleAgentRun } from "@tesseract/protocol/fixtures";

import Slider from "@/components/ui/slider";
import EarlierTurn from "@/features/chat/components/earlier-turn";
import ReplyActions from "@/features/chat/components/reply-actions";
import SpeechBar from "@/features/speech/components/speech-bar";
import SpeechSheet from "@/features/speech/components/speech-sheet";
import { useReadAloudEntry } from "@/features/speech/hooks/use-read-aloud-entry";
import { useStopSpeechOnLeave } from "@/features/speech/hooks/use-stop-speech-on-leave";
import * as player from "@/features/speech/services/speech-player";
import { useSpeechSettingsStore } from "@/features/speech/store/speech-settings-store";
import { IDLE_SPEECH, useSpeechStore } from "@/features/speech/store/speech-store";
import type { SpeechVoice } from "@/features/speech/types";
import { nextSpeed, SAMPLE_SPEECH_ID } from "@/features/speech/utils/controls";
import { LEAVE_GRACE_MS } from "@/features/speech/utils/viewers";
import { deviceVoices, sortVoices } from "@/features/speech/utils/voices";
import * as clipboard from "@/lib/clipboard";

jest.mock("@/features/speech/services/speech-player", () => ({
  isSpeechAvailable: jest.fn(() => true),
  listVoices: jest.fn(async () => []),
  speechPlayer: { play: jest.fn(async () => undefined), toggle: jest.fn(async () => undefined), pause: jest.fn(), resume: jest.fn(), stop: jest.fn(), skip: jest.fn() },
}));
jest.mock("@/lib/clipboard", () => ({ ...jest.requireActual("@/lib/clipboard"), __esModule: true }));

const speechPlayer = jest.mocked(player.speechPlayer);
const isAvailable = jest.mocked(player.isSpeechAvailable);
const listVoices = jest.mocked(player.listVoices);

const voice = (id: string, language: string, enhanced = false): SpeechVoice => ({ id, name: id, language, enhanced });
const voices = [voice("anna", "de-DE"), voice("sam", "en-US"), voice("ava", "en-US", true), voice("kate", "en_GB")];

const metrics = { frame: { x: 0, y: 0, width: 320, height: 640 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const show = (node: ReactNode) => render(<SafeAreaProvider initialMetrics={metrics}>{node}</SafeAreaProvider>);
const speak = (state: Partial<typeof IDLE_SPEECH>) => act(async () => useSpeechStore.setState({ ...IDLE_SPEECH, ...state }));

beforeEach(() => {
  jest.clearAllMocks();
  isAvailable.mockReturnValue(true);
  listVoices.mockResolvedValue(voices);
  useSpeechStore.setState(IDLE_SPEECH);
  useSpeechSettingsStore.getState().reset();
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe("ReplyActions", () => {
  const actions = <ReplyActions id="run_1" text="Hello **there**" copyTestID="copy" speakTestID="speak" />;

  it("puts the speaker right after copy", async () => {
    await show(actions);
    expect(screen.getAllByRole("button").map((button) => button.props.testID)).toEqual(["copy", "speak"]);
  });

  it("follows the reading of its own reply only", async () => {
    await show(actions);
    await fireEvent.press(screen.getByLabelText("Read aloud"));
    expect(speechPlayer.toggle).toHaveBeenCalledWith("run_1", "Hello **there**", undefined);

    await speak({ activeId: "run_2", status: "speaking" });
    expect(screen.getByTestId("speak")).toHaveProp("accessibilityLabel", "Read aloud");

    await speak({ activeId: "run_1", status: "loading" });
    expect(screen.getByTestId("speak")).toBeEnabled();
    expect(screen.getByLabelText("Loading")).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText("Cancel reading"));
    expect(speechPlayer.stop).toHaveBeenCalledTimes(1);

    await speak({ activeId: "run_1", status: "speaking" });
    expect(screen.getByLabelText("Pause reading")).toBeSelected();
    await speak({ activeId: "run_1", status: "paused" });
    await fireEvent.press(screen.getByLabelText("Resume reading"));
    expect(speechPlayer.toggle).toHaveBeenCalledTimes(2);
  });

  it("hides the speaker where speech is unavailable, or with nothing to read", async () => {
    isAvailable.mockReturnValue(false);
    const view = await show(actions);
    expect(screen.getByTestId("copy")).toBeOnTheScreen();
    expect(screen.queryByTestId("speak")).toBeNull();
    await view.unmount();

    isAvailable.mockReturnValue(true);
    await show(<ReplyActions id="run_1" text="  " speakTestID="speak" />);
    expect(screen.queryByTestId("speak")).toBeNull();
  });

  it("offers the speaker without a clipboard", async () => {
    jest.replaceProperty(clipboard, "Clipboard", null);
    await show(actions);
    expect(screen.queryByTestId("copy")).toBeNull();
    expect(screen.getByTestId("speak")).toBeOnTheScreen();
  });

  it("reads an earlier turn under its run id", async () => {
    await show(<EarlierTurn run={{ ...sampleAgentRun, result: "Done." }} />);
    await fireEvent.press(screen.getByLabelText("Read aloud"));
    expect(speechPlayer.toggle).toHaveBeenCalledWith(sampleAgentRun.id, "Done.", undefined);
  });
});

describe("SpeechBar", () => {
  it("shows only while a reply of its chat is read", async () => {
    await show(<SpeechBar ids={["run_1", "run_2"]} />);
    expect(screen.queryByTestId("speech-bar")).toBeNull();
    await speak({ activeId: "other", status: "speaking" });
    expect(screen.queryByTestId("speech-bar")).toBeNull();
    for (const status of ["loading", "speaking", "paused"] as const) {
      await speak({ activeId: "run_1", status });
      expect(screen.getByTestId("speech-bar")).toBeOnTheScreen();
    }
    await speak({});
    expect(screen.queryByTestId("speech-bar")).toBeNull();
  });

  it("controls the reading", async () => {
    await show(<SpeechBar ids={["run_1"]} />);
    await speak({ activeId: "run_1", status: "speaking", sentence: "First one.", progress: 0.4 });
    expect(screen.getByTestId("speech-sentence")).toHaveTextContent("First one.");
    expect(screen.getByRole("progressbar")).toHaveAccessibilityValue({ now: 40 });
    await fireEvent.press(screen.getByTestId("speech-back"));
    await fireEvent.press(screen.getByTestId("speech-forward"));
    expect(speechPlayer.skip.mock.calls).toEqual([[-1], [1]]);
    await fireEvent.press(screen.getByTestId("speech-play-pause"));
    expect(speechPlayer.pause).toHaveBeenCalledTimes(1);
    await speak({ activeId: "run_1", status: "paused" });
    await fireEvent.press(screen.getByTestId("speech-play-pause"));
    expect(speechPlayer.resume).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByTestId("speech-stop"));
    expect(speechPlayer.stop).toHaveBeenCalledTimes(1);
  });

  it("cycles the speed presets", async () => {
    await show(<SpeechBar ids={["run_1"]} />);
    await speak({ activeId: "run_1", status: "speaking" });
    expect(screen.getByTestId("speech-speed")).toHaveTextContent("1×");
    await fireEvent.press(screen.getByTestId("speech-speed"));
    expect(screen.getByTestId("speech-speed")).toHaveTextContent("1.25×");
    expect(useSpeechSettingsStore.getState().rate).toBe(1.25);
    expect([0.5, 1.3, 2, 2.5].map(nextSpeed)).toEqual([0.75, 1.5, 0.75, 0.75]);
  });

  it("reports a failed reading until it is dismissed", async () => {
    await show(<SpeechBar ids={["run_1"]} />);
    await speak({ activeId: "other", error: "No voice" });
    expect(screen.queryByTestId("speech-error")).toBeNull();
    await speak({ activeId: "run_1", error: "No voice" });
    expect(screen.getByText("No voice")).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText("Dismiss"));
    expect(speechPlayer.stop).toHaveBeenCalledTimes(1);
  });

  it("keeps the controls open when the reading ends", async () => {
    await show(<SpeechBar ids={["run_1"]} />);
    await speak({ activeId: "run_1", status: "speaking" });
    await fireEvent.press(screen.getByTestId("speech-controls"));
    expect(screen.getByTestId("speech-sheet")).toBeOnTheScreen();
    await speak({});
    expect(screen.getByTestId("speech-sheet")).toBeOnTheScreen();
  });
});

describe("SpeechSheet", () => {
  const open = () => show(<SpeechSheet visible onClose={jest.fn()} />);
  const adjust = (id: string, actionName: string) => fireEvent(screen.getByTestId(id), "accessibilityAction", { nativeEvent: { actionName } });

  it("updates the settings and resets them", async () => {
    await open();
    await adjust("speech-rate", "increment");
    await adjust("speech-pitch", "decrement");
    await adjust("speech-volume", "decrement");
    expect(useSpeechSettingsStore.getState()).toMatchObject({ rate: 1.05, pitch: 0.95, volume: 0.95 });
    expect(screen.getByTestId("speech-volume")).toHaveAccessibilityValue({ text: "95%" });
    await fireEvent.press(screen.getByTestId("speech-reset"));
    expect(useSpeechSettingsStore.getState()).toMatchObject({ rate: 1, pitch: 1, volume: 1, voiceId: null });
  });

  it("picks a voice from the device's language, or from all of them", async () => {
    await open();
    await fireEvent.press(screen.getByTestId("speech-voice"));
    await waitFor(() => expect(screen.getByTestId("speech-voice-ava")).toBeOnTheScreen());
    expect(within(screen.getByTestId("speech-voice-ava")).getByText("Enhanced")).toBeOnTheScreen();
    expect(screen.getByTestId("speech-voice-automatic")).toBeSelected();
    expect(screen.queryByTestId("speech-voice-anna")).toBeNull();
    await fireEvent.press(screen.getByTestId("speech-voices-all"));
    await fireEvent.press(screen.getByTestId("speech-voice-anna"));
    expect(useSpeechSettingsStore.getState().voiceId).toBe("anna");
    await fireEvent.press(screen.getByTestId("speech-voices-done"));
    expect(screen.getByTestId("speech-voice")).toHaveTextContent(/anna/);
  });

  it("previews only when nothing else is read, and stops the preview with the sheet", async () => {
    const view = await open();
    await speak({ activeId: "run_1", status: "paused" });
    expect(screen.getByTestId("speech-preview")).toBeDisabled();
    await speak({});
    await fireEvent.press(screen.getByTestId("speech-preview"));
    expect(speechPlayer.play).toHaveBeenCalledWith(SAMPLE_SPEECH_ID, expect.any(String));
    await speak({ activeId: SAMPLE_SPEECH_ID, status: "speaking" });
    expect(screen.getByText("Stop preview")).toBeOnTheScreen();
    await view.unmount();
    expect(speechPlayer.stop).toHaveBeenCalledTimes(1);
  });

  it("orders voices by region, language and quality", () => {
    expect(sortVoices(voices, "en-US").map(({ id }) => id)).toEqual(["ava", "sam", "kate", "anna"]);
    expect(deviceVoices(voices, "en-US", "anna").map(({ id }) => id)).toContain("anna");
    expect(deviceVoices(voices, "ja-JP", null)).toHaveLength(voices.length);
  });
});

describe("Slider", () => {
  const onChange = jest.fn();
  const slider = <Slider label="Speed" value={1} min={0} max={2} step={0.5} format={(value) => `${value}×`} onChange={onChange} testID="slider" />;

  it("is adjustable by a screen reader, within its range", async () => {
    const view = await show(slider);
    expect(screen.getByRole("adjustable", { name: "Speed" })).toHaveAccessibilityValue({ text: "1×" });
    await fireEvent(screen.getByTestId("slider"), "accessibilityAction", { nativeEvent: { actionName: "increment" } });
    await fireEvent(screen.getByTestId("slider"), "accessibilityAction", { nativeEvent: { actionName: "decrement" } });
    expect(onChange.mock.calls).toEqual([[1.5], [0.5]]);
    onChange.mockClear();
    await view.rerender(<Slider label="Speed" value={2} min={0} max={2} step={0.5} onChange={onChange} testID="slider" />);
    await fireEvent(screen.getByTestId("slider"), "accessibilityAction", { nativeEvent: { actionName: "increment" } });
    expect(onChange).not.toHaveBeenCalled();
  });

  it("commits once, on release", async () => {
    await show(slider);
    await fireEvent(screen.getByTestId("slider"), "layout", { nativeEvent: { layout: { width: 224 } } });
    await act(async () => fireGestureHandler<PanGesture>(getByGestureTestId("slider-pan"), [{ x: 112 }, { x: 160 }, { x: 212 }]));
    expect(onChange.mock.calls).toEqual([[2]]);
  });
});

describe("useReadAloudEntry", () => {
  it("opens the controls, and is left out without speech", async () => {
    const { result, rerender } = await renderHook(() => useReadAloudEntry());
    expect(result.current).toMatchObject({ title: "Read aloud", value: "1×", sheet: { visible: false } });
    await act(async () => result.current?.open());
    expect(result.current?.sheet.visible).toBe(true);
    isAvailable.mockReturnValue(false);
    await rerender({});
    expect(result.current).toBeNull();
  });
});

describe("useStopSpeechOnLeave", () => {
  type Props = { ids: string[]; settled: boolean };
  const view = (ids: string[], settled = true) =>
    renderHook(({ ids, settled }: Props) => useStopSpeechOnLeave(ids, settled), { initialProps: { ids, settled } });
  const pass = () => act(async () => jest.advanceTimersByTime(LEAVE_GRACE_MS));

  beforeEach(async () => {
    jest.useFakeTimers();
    await speak({ activeId: "run_1", status: "speaking" });
  });

  it("stops the chat's reading on leaving, not another chat's", async () => {
    const other = await view(["other"]);
    const chat = await view(["run_1"]);
    await other.unmount();
    await pass();
    expect(speechPlayer.stop).not.toHaveBeenCalled();
    await chat.unmount();
    await pass();
    expect(speechPlayer.stop).toHaveBeenCalledTimes(1);
  });

  it("keeps reading while the next turn loads, in place or in a new screen", async () => {
    const chat = await view(["run_1"]);
    await chat.rerender({ ids: [], settled: false });
    await pass();
    await chat.rerender({ ids: ["run_1", "run_2"], settled: true });
    await pass();
    await chat.unmount();
    const next = await view([], false);
    await pass();
    await next.rerender({ ids: ["run_1", "run_2", "run_3"], settled: true });
    await pass();
    expect(speechPlayer.stop).not.toHaveBeenCalled();
    await next.unmount();
    await pass();
    expect(speechPlayer.stop).toHaveBeenCalledTimes(1);
  });

  it("stops once the view that replaced the chat turns out to show another one", async () => {
    const chat = await view(["run_1"]);
    await chat.rerender({ ids: [], settled: false });
    await pass();
    expect(speechPlayer.stop).not.toHaveBeenCalled();
    await chat.rerender({ ids: ["other"], settled: true });
    await pass();
    expect(speechPlayer.stop).toHaveBeenCalledTimes(1);
    await chat.unmount();
  });

  it("keeps reading while a second view shows the chat", async () => {
    const first = await view(["run_1"]);
    const second = await view(["run_1"]);
    await first.unmount();
    await pass();
    expect(speechPlayer.stop).not.toHaveBeenCalled();
    await second.unmount();
    await pass();
    expect(speechPlayer.stop).toHaveBeenCalledTimes(1);
  });
});
