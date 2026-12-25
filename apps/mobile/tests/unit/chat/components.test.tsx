import { Text } from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { sampleAgentRun, sampleUpload } from "@tesseract/protocol/fixtures";

import AttachmentChip from "@/features/attachments/components/attachment-chip";
import AttachmentTray from "@/features/attachments/components/attachment-tray";
import ChatComposer from "@/features/chat/components/chat-composer";
import ChoiceSheet from "@/features/chat/components/choice-sheet";
import ComposerBar from "@/features/chat/components/composer-bar";
import { AGENT_MODE_OPTIONS, AGENT_MODE_SHEET } from "@/features/chat/utils/modes";
import { greetingTitle } from "@/features/chat/utils/suggestions";
import RunMessage from "@/features/chat/components/run-message";
import RecordingBar from "@/features/voice/components/recording-bar";
import VoiceBubble from "@/features/voice/components/voice-bubble";
import Waveform from "@/features/voice/components/waveform";

import { chatComposerState } from "./fixtures";

jest.mock("@/features/attachments/hooks/use-upload-source", () => ({
  useUploadSource: () => ({ uri: "http://sandbox/upload", headers: { Authorization: "Bearer t" } }),
}));

const mockPlayback = {
  playing: false,
  loading: false,
  progress: 0,
  levels: [0.2, 0.4],
  durationLabel: "0:30",
  error: null,
  toggle: jest.fn(),
};
jest.mock("@/features/voice/hooks/use-voice-playback", () => ({ useVoicePlayback: () => mockPlayback }));

const isDisabled = (label: string) => screen.getByLabelText(label).props.accessibilityState?.disabled;

describe("<ComposerBar />", () => {
  const base = { value: "", onChangeText: jest.fn(), placeholder: "Message", onPrimary: jest.fn() };

  it("shows a mic for an empty draft and forwards typing and attach", async () => {
    const onAttach = jest.fn();
    await render(<ComposerBar {...base} primary="mic" onAttach={onAttach} />);
    await fireEvent.changeText(screen.getByLabelText("Message"), "hello");
    expect(base.onChangeText).toHaveBeenCalledWith("hello");
    await fireEvent.press(screen.getByLabelText("Record voice message"));
    expect(base.onPrimary).toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText("Attach"));
    expect(onAttach).toHaveBeenCalled();
  });

  it("disables send until allowed and swaps the row for a replacement", async () => {
    await render(<ComposerBar {...base} primary="send" primaryDisabled />);
    expect(isDisabled("Send")).toBe(true);
    await render(<ComposerBar {...base} primary="send" replacement={<Text>recording</Text>} />);
    expect(screen.queryByLabelText("Message")).toBeNull();
    expect(screen.getByText("recording")).toBeOnTheScreen();
  });
});

describe("<ChatComposer />", () => {
  it("lets a provider warning be dismissed, but not one that stops messages", async () => {
    const dismissProblem = jest.fn();
    const warning = chatComposerState({ problem: { message: "Claude: signed out.", blocks: false }, dismissProblem });
    const { rerender } = await render(<ChatComposer composer={warning} placeholder="Message" />);
    await fireEvent.press(screen.getByLabelText("Dismiss"));
    expect(dismissProblem).toHaveBeenCalledTimes(1);

    await rerender(<ChatComposer composer={chatComposerState({ problem: { message: "Claude is turned off.", blocks: true } })} placeholder="Message" />);
    expect(screen.getByText("Claude is turned off.")).toBeOnTheScreen();
    expect(screen.queryByLabelText("Dismiss")).toBeNull();
  });

  it("wires the toolbar, errors and the recording bar", async () => {
    const composer = chatComposerState({ error: "Too big", voice: { phase: "failed", error: "STT is off", elapsedLabel: "0:04" } });
    await render(<ChatComposer composer={composer} placeholder="Message" />);
    expect(screen.getByText("Too big")).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText("Dismiss"));
    expect(composer.dismissError).toHaveBeenCalled();
    expect(screen.getByText("STT is off")).toBeOnTheScreen();
    expect(screen.getByText("0:04")).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText("Retry voice message"));
    expect(composer.voice.retry).toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText("Discard recording"));
    expect(composer.voice.discard).toHaveBeenCalled();
  });

  it("asks whether a new chat gets a project and what to call it", async () => {
    const composer = chatComposerState({ newProject: { visible: true, name: "my-site", hint: "Created as /workspace/projects/my-site" } });
    await render(<ChatComposer composer={composer} placeholder="Message" />);
    expect(screen.getByText("Created as /workspace/projects/my-site")).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByDisplayValue("my-site"), "blog");
    expect(composer.newProject.setName).toHaveBeenCalledWith("blog");
    await fireEvent.press(screen.getByText("Create project"));
    expect(composer.newProject.create).toHaveBeenCalled();
    await fireEvent.press(screen.getByText("Chat without a project"));
    expect(composer.newProject.skip).toHaveBeenCalled();
  });

  it("lists slash command hints above the input and picks one", async () => {
    const composer = chatComposerState({
      text: "/de",
      slash: {
        items: [{ name: "deploy", label: "/deploy", description: "Deploy the app", tag: { label: "Project", tone: "success" } }],
        select: jest.fn(),
      },
    });
    await render(<ChatComposer composer={composer} placeholder="Message" />);
    expect(screen.getByText("Deploy the app")).toBeOnTheScreen();
    expect(screen.getByText("Project")).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText("/deploy"));
    expect(composer.slash.select).toHaveBeenCalledWith("deploy");
  });

  it("shows a dismissible transcription notice", async () => {
    const composer = chatComposerState({ notice: "Gemini unavailable — used native transcription: quota" });
    await render(<ChatComposer composer={composer} placeholder="Message" />);
    expect(screen.getByText("Gemini unavailable — used native transcription: quota")).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText("Dismiss"));
    expect(composer.dismissNotice).toHaveBeenCalled();
  });

  it("starts voice from the mic and lists draft attachments", async () => {
    const composer = chatComposerState({
      attachments: {
        items: [
          {
            key: "k1",
            uri: "file:///a.pdf",
            name: "a.pdf",
            mimeType: "application/pdf",
            sizeBytes: 2048,
            kind: "pdf",
            status: "error",
            upload: null,
            error: "Upload failed",
          },
        ],
      },
    });
    await render(<ChatComposer composer={composer} placeholder="Message" />);
    await fireEvent.press(screen.getByLabelText("Record voice message"));
    expect(composer.startVoice).toHaveBeenCalled();
    expect(screen.getByText("Upload failed")).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText("Retry a.pdf"));
    expect(composer.attachments.retry).toHaveBeenCalledWith("k1");
    await fireEvent.press(screen.getByLabelText("Remove a.pdf"));
    expect(composer.attachments.remove).toHaveBeenCalledWith("k1");
  });
});

describe("<RecordingBar />", () => {
  it("cancels or finishes while recording and shows transcription progress", async () => {
    const props = { levels: [0.1, 0.5], elapsedLabel: "0:12", onCancel: jest.fn(), onFinish: jest.fn(), onRetry: jest.fn() };
    await render(<RecordingBar phase="recording" {...props} />);
    await fireEvent.press(screen.getByLabelText("Cancel recording"));
    expect(props.onCancel).toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText("Finish recording"));
    expect(props.onFinish).toHaveBeenCalled();

    await render(<RecordingBar phase="transcribing" statusLabel="Transcribing…" {...props} />);
    expect(screen.getByText("Transcribing…")).toBeOnTheScreen();
    expect(screen.queryByLabelText("Finish recording")).toBeNull();
  });
});

describe("<VoiceBubble /> and <Waveform />", () => {
  it("toggles playback and shows the duration", async () => {
    const onToggle = jest.fn();
    await render(<VoiceBubble playing={false} levels={[0.3, 0.6]} progress={0.5} durationLabel="0:30" onToggle={onToggle} />);
    expect(screen.getByText("0:30")).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText("Play voice message"));
    expect(onToggle).toHaveBeenCalled();
    await render(<VoiceBubble playing levels={[]} progress={0} durationLabel={null} onToggle={onToggle} />);
    expect(screen.getByLabelText("Pause voice message")).toBeOnTheScreen();
  });

  it("renders one dash column per level", async () => {
    const { toJSON } = await render(<Waveform levels={[0.1, 0.2, 0.3]} progress={0.34} />);
    const tree = toJSON();
    expect(Array.isArray(tree) ? null : tree?.children).toHaveLength(3);
  });
});

describe("<RunMessage />", () => {
  it("shows a text prompt with its attachments", async () => {
    await render(<RunMessage run={sampleAgentRun} />);
    expect(screen.getByText(sampleAgentRun.prompt)).toBeOnTheScreen();
    expect(screen.getByLabelText(sampleUpload.name)).toBeOnTheScreen();
  });

  it("shows a voice prompt as a playable bubble with its transcript", async () => {
    const audio = { ...sampleUpload, id: "upl_voice00001", kind: "audio" as const, name: "voice.m4a", mimeType: "audio/mp4" };
    await render(<RunMessage run={{ ...sampleAgentRun, attachments: [audio] }} />);
    expect(screen.getByText(sampleAgentRun.prompt)).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText("Play voice message"));
    expect(mockPlayback.toggle).toHaveBeenCalled();
    expect(screen.queryByLabelText("voice.m4a")).toBeNull();
  });
});

describe("<AttachmentTray /> and <AttachmentChip />", () => {
  it("renders nothing without items and chips with state", async () => {
    const { toJSON } = await render(<AttachmentTray items={[]} onRemove={jest.fn()} onRetry={jest.fn()} />);
    expect(toJSON()).toBeNull();
    await render(<AttachmentChip name="shot.png" kind="image" thumbnailUri="file:///shot.png" status="uploading" onRemove={jest.fn()} />);
    expect(screen.getByLabelText("shot.png")).toBeOnTheScreen();
    expect(screen.getByLabelText("Remove shot.png")).toBeOnTheScreen();
  });
});

describe("<ChoiceSheet />", () => {
  it("lists options with badges and a footnote, marks the selected one and reports choices", async () => {
    const onSelect = jest.fn();
    await render(
      <ChoiceSheet
        visible
        title={AGENT_MODE_SHEET.title}
        footnote={AGENT_MODE_SHEET.footnote}
        options={AGENT_MODE_OPTIONS}
        selectedId="plan"
        onSelect={onSelect}
        onClose={jest.fn()}
      />,
    );
    expect(screen.getByText("Select mode")).toBeOnTheScreen();
    expect(screen.getByText("Default")).toBeOnTheScreen();
    expect(screen.getByText(AGENT_MODE_SHEET.footnote)).toBeOnTheScreen();
    expect(screen.getByLabelText("Plan").props.accessibilityState.selected).toBe(true);
    await fireEvent.press(screen.getByLabelText("Edit"));
    expect(onSelect).toHaveBeenCalledWith("acceptEdits");
  });
});

describe("<ChatComposer /> while Claude works", () => {
  it("offers Stop for an empty draft and Send once there is one", async () => {
    const onStop = jest.fn();
    await render(<ChatComposer composer={chatComposerState()} placeholder="Message" onStop={onStop} />);
    await fireEvent.press(screen.getByLabelText("Stop"));
    expect(onStop).toHaveBeenCalled();
    await render(<ChatComposer composer={chatComposerState({ text: "next", primary: "send", canSend: true })} placeholder="Message" onStop={onStop} />);
    expect(screen.queryByLabelText("Stop")).toBeNull();
    expect(screen.getByLabelText("Send")).toBeOnTheScreen();
  });

  it("lists queued messages and drops one", async () => {
    const onRemove = jest.fn();
    await render(
      <ChatComposer
        composer={chatComposerState()}
        placeholder="Message"
        queued={{
          messages: [
            { id: "q1", prompt: "then deploy", attachmentIds: [], attachments: [] },
            {
              id: "q2",
              prompt: "look at this",
              attachmentIds: ["upl_1"],
              attachments: [{ key: "k1", uri: "file:///shot.png", name: "shot.png", mimeType: "image/png", sizeBytes: 2048, kind: "image", status: "ready", upload: null, error: null }],
            },
          ],
          onRemove,
        }}
      />,
    );
    expect(screen.getByText("then deploy")).toBeOnTheScreen();
    expect(screen.getByText("2 messages queued, sent one at a time as each run finishes")).toBeOnTheScreen();
    expect(screen.getByLabelText("shot.png")).toBeOnTheScreen();
    expect(screen.queryByLabelText("Remove shot.png")).toBeNull();
    await fireEvent.press(screen.getAllByLabelText("Remove queued message")[0]!);
    expect(onRemove).toHaveBeenCalledWith("q1");
  });
});

describe("greetingTitle", () => {
  it("greets by first name and falls back without one", () => {
    expect(greetingTitle("Ada Lovelace")).toBe("Hello, Ada\nHow can I help you?");
    expect(greetingTitle(null)).toBe("Hello\nHow can I help you?");
  });
});
