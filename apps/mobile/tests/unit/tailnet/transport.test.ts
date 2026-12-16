import type { HttpRequestInit } from "@tesseract/client";

import { tailnetFetch } from "@/features/tailnet/api/transport";

const mockPeek = jest.fn<string | null, [string]>();
const mockClose = jest.fn<Promise<void>, [string]>();
const mockResolve = jest.fn<Promise<string>, [string]>();

jest.mock("@/features/tailnet/services/tailnet", () => ({
  claimOverTailnet: jest.fn(),
  peekTailnetUrl: (url: string) => mockPeek(url),
  closeTailnetForward: (url: string) => mockClose(url),
  resolveTailnetUrl: (url: string) => mockResolve(url),
}));

const URL_ = "http://box.tail.ts.net:7000/v1/projects";
const init = (method: string): HttpRequestInit => ({ method, headers: {}, signal: new AbortController().signal });
const ok = { ok: true, status: 200 };

describe("tailnetFetch", () => {
  const fetchMock = jest.fn();

  beforeEach(() => {
    jest.resetAllMocks();
    (globalThis as { fetch?: unknown }).fetch = fetchMock;
  });

  it("drops a dead forward and retries a read on a fresh one", async () => {
    mockPeek.mockReturnValue("http://127.0.0.1:1111/v1/projects");
    mockResolve.mockResolvedValue("http://127.0.0.1:2222/v1/projects");
    mockClose.mockResolvedValue();
    fetchMock.mockRejectedValueOnce(new TypeError("Network request failed")).mockResolvedValueOnce(ok);

    await expect(tailnetFetch(URL_, init("GET"))).resolves.toBe(ok);
    expect(mockClose).toHaveBeenCalledWith(URL_);
    expect(fetchMock).toHaveBeenLastCalledWith("http://127.0.0.1:2222/v1/projects", expect.anything());
  });

  it("drops the forward but does not replay a write", async () => {
    mockPeek.mockReturnValue("http://127.0.0.1:1111/v1/projects");
    mockClose.mockResolvedValue();
    fetchMock.mockRejectedValueOnce(new TypeError("Network request failed"));

    await expect(tailnetFetch(URL_, init("POST"))).rejects.toThrow("Network request failed");
    expect(mockClose).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("leaves non-tailnet urls alone", async () => {
    mockPeek.mockImplementation((url) => url);
    fetchMock.mockRejectedValueOnce(new TypeError("offline"));

    await expect(tailnetFetch("https://example.com/x", init("GET"))).rejects.toThrow("offline");
    expect(mockClose).not.toHaveBeenCalled();
  });
});
