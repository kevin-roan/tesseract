import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react-native";
import * as DocumentPicker from "expo-document-picker";
import * as Sharing from "expo-sharing";
import type { TailnetStatus } from "@tesseract/protocol";

import ReceivedFilesScreen from "@/app/settings/received-files";
import { useSandboxStore } from "@/features/sandbox/store/sandbox-store";
import { useSendFile } from "@/features/taildrop";
import { savedFiles } from "@/features/taildrop/services/files";
import { TAILDROP_COPY } from "@/features/taildrop/utils/content";
import { formatSize, hostOfUrl } from "@/features/taildrop/utils/files";
import { taildropReceive, taildropSend, taildropWaiting } from "@/features/tailnet";
import { useTailnetStore } from "@/features/tailnet/store/tailnet-store";

import { __reset as resetFiles, __setFile } from "../../mocks/expo-file-system";
import { createTestQueryClient, createWrapper } from "../sandbox/helpers";

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useIsFocused: () => true,
}));
jest.mock("@/lib/confirm", () => ({ confirm: jest.fn(async () => true) }));
jest.mock("@/components/ui/toast", () => ({ showToast: jest.fn() }));
jest.mock("@/features/tailnet", () => {
  const { useTailnetStore: store } = jest.requireActual("@/features/tailnet/store/tailnet-store");
  return {
    ...jest.requireActual("@/features/tailnet/utils/mode"),
    taildropSend: jest.fn(async () => undefined),
    taildropWaiting: jest.fn(async () => []),
    taildropReceive: jest.fn(async (name: string) => `file:///document/Taildrop/${name}`),
    taildropDelete: jest.fn(async () => undefined),
    useTailnetStatus: () => store((state: { status: TailnetStatus | null }) => state.status),
  };
});

const running: TailnetStatus = {
  state: "running",
  hostName: "phone",
  dnsName: "phone.tail1.ts.net.",
  ips: ["100.101.0.9"],
  magicDnsSuffix: "tail1.ts.net",
  loginServer: "https://controlplane.tailscale.com",
  error: null,
  peers: [{ id: "nDesk", hostName: "desk", dnsName: "desk.tail1.ts.net.", ips: ["100.101.0.2"], os: "linux", online: true, userLoginName: "me@x", tags: [] }],
  selfUser: { loginName: "me@x", displayName: "Me" },
};

beforeEach(() => {
  jest.clearAllMocks();
  (taildropWaiting as jest.Mock).mockResolvedValue([]);
  resetFiles();
  useTailnetStore.setState({ status: running });
  useSandboxStore.setState({
    sandboxes: [{ id: "sbx_1", name: "Desk", baseUrl: "http://desk.tail1.ts.net:7702", addedAt: "" }],
    activeId: "sbx_1",
    tokens: {},
    hydrated: true,
  });
});

describe("taildrop utils", () => {
  it("formats sizes and reads hosts", () => {
    expect(formatSize(512)).toBe("512 B");
    expect(formatSize(1536)).toBe("1.5 KB");
    expect(formatSize(50 * 1024 * 1024)).toBe("50 MB");
    expect(hostOfUrl("http://Desk.tail1.ts.net:7702/x")).toBe("desk.tail1.ts.net");
    expect(hostOfUrl("nope")).toBeNull();
  });

  it("lists the files received earlier", () => {
    __setFile("file:///document/Taildrop/a.txt", "", 10);
    __setFile("file:///document/elsewhere/b.txt", "", 3);
    expect(savedFiles()).toEqual([{ name: "a.txt", uri: "file:///document/Taildrop/a.txt", size: 10 }]);
  });
});

describe("useSendFile", () => {
  it("sends a picked document to the active computer's tailnet peer", async () => {
    (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValueOnce({ canceled: false, assets: [{ uri: "file:///cache/r.pdf", name: "r.pdf" }] });
    const { result } = await renderHook(() => useSendFile(), { wrapper: createWrapper(createTestQueryClient()) });
    expect(result.current.available).toBe(true);
    await act(async () => result.current.send());
    await waitFor(() => expect(taildropSend).toHaveBeenCalledWith("nDesk", "file:///cache/r.pdf", "r.pdf"));
  });

  it("is hidden for computers that are not tailnet peers", async () => {
    useSandboxStore.setState({ sandboxes: [{ id: "sbx_1", name: "Lab", baseUrl: "http://192.168.1.5:7700", addedAt: "" }], activeId: "sbx_1" });
    const { result } = await renderHook(() => useSendFile(), { wrapper: createWrapper(createTestQueryClient()) });
    expect(result.current.available).toBe(false);
  });
});

describe("received files", () => {
  it("receives a waiting file and shares it", async () => {
    (taildropWaiting as jest.Mock).mockResolvedValue([{ name: "photo.jpg", size: 2048 }]);
    await render(<ReceivedFilesScreen />, { wrapper: createWrapper(createTestQueryClient()) });
    await fireEvent.press(await screen.findByTestId("received-files-waiting-photo.jpg"));
    await waitFor(() => expect(taildropReceive).toHaveBeenCalledWith("photo.jpg"));
    await waitFor(() => expect(Sharing.shareAsync).toHaveBeenCalledWith("file:///document/Taildrop/photo.jpg", { dialogTitle: "photo.jpg" }));
  });

  it("says how to get files when there are none", async () => {
    await render(<ReceivedFilesScreen />, { wrapper: createWrapper(createTestQueryClient()) });
    expect(await screen.findByText(TAILDROP_COPY.empty)).toBeOnTheScreen();
  });
});
