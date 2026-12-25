import { TAILDROP_PEER_NOT_READY, taildropSendError } from "@/features/tailnet/utils/errors";

describe("taildropSendError", () => {
  it("explains a device that has no Taildrop manager", () => {
    const native = new Error("TailnetException: tailnet: send file: 500 Internal Server Error: failed to get taildrop manager");
    expect(taildropSendError(native)).toMatchObject({ message: TAILDROP_PEER_NOT_READY, cause: native });
  });

  it("passes other errors through", () => {
    const other = new Error("tailnet: node is not started");
    expect(taildropSendError(other)).toBe(other);
  });
});
