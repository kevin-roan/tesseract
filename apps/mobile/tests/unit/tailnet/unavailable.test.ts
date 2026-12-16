import type { DeviceKey } from "@tesseract/protocol";

import { TailnetUnavailableError, connectTailnet, forwardTailnetUrl, isTailnetUnavailableError } from "@/features/tailnet";
import { useTailnetStore } from "@/features/tailnet/store/tailnet-store";

jest.mock("@/modules/tesseract-tailnet", () => ({
  isTailnetAvailable: () => false,
  addStatusListener: () => ({ remove: () => undefined }),
}));

const key: DeviceKey = {
  authKey: "key-1",
  loginServer: "https://hs.example.com",
  magicDnsSuffix: "tesseract.internal",
  hostname: "phone",
  tags: [],
  expiresAt: "2099-01-01T00:00:00.000Z",
};

describe("without the network library", () => {
  it("keeps the config but fails joining with a typed error", async () => {
    const error = await connectTailnet(key).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(TailnetUnavailableError);
    expect(isTailnetUnavailableError(error)).toBe(true);
    expect(useTailnetStore.getState().config?.hostname).toBe("phone");
  });

  it("refuses to forward instead of falling back to the plain URL", async () => {
    await expect(forwardTailnetUrl("http://box.tesseract.internal:7700")).rejects.toBeInstanceOf(TailnetUnavailableError);
  });
});
