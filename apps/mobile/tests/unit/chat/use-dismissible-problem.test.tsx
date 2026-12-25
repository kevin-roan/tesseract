import { act, renderHook } from "@testing-library/react-native";
import type { Provider } from "@tesseract/protocol";

import { useDismissibleProblem } from "@/features/chat/hooks/use-dismissible-problem";
import { useDismissedProblemsStore } from "@/features/chat/store/dismissed-problems-store";
import type { ProviderProblem } from "@/features/chat/utils/providers";

import { resetSandboxState, seedActiveSandbox } from "../sandbox/helpers";

type Props = { problem: ProviderProblem | null; state: Provider["state"] };

const signedOut: Props = { problem: { message: "Claude: signed out.", blocks: false }, state: "signed_out" };

const render = (initialProps: Props) =>
  renderHook(({ problem, state }: Props) => useDismissibleProblem(problem, { id: "claude", state }), { initialProps });

beforeEach(() => {
  resetSandboxState();
  seedActiveSandbox();
  useDismissedProblemsStore.setState({ dismissed: {} });
});

describe("useDismissibleProblem", () => {
  it("keeps a dismissed warning away in every chat, and shows a different one", async () => {
    const { result, rerender } = await render(signedOut);
    expect(result.current.problem).toEqual(signedOut.problem);
    await act(async () => result.current.dismissProblem?.());
    expect(result.current.problem).toBeNull();

    const other = await render(signedOut);
    expect(other.result.current.problem).toBeNull();

    const failed: Props = { problem: { message: "Claude: error.", blocks: false }, state: "error" };
    await rerender(failed);
    expect(result.current.problem).toEqual(failed.problem);
  });

  it("warns again once the provider worked in between, not after a mere check", async () => {
    const { result, rerender } = await render(signedOut);
    await act(async () => result.current.dismissProblem?.());
    await rerender({ problem: null, state: "checking" });
    await rerender(signedOut);
    expect(result.current.problem).toBeNull();
    await rerender({ problem: null, state: "ready" });
    await rerender(signedOut);
    expect(result.current.problem).toEqual(signedOut.problem);
  });

  it("never hides what stops messages", async () => {
    const blocking: Props = { problem: { message: "Claude is turned off.", blocks: true }, state: "disabled" };
    const { result } = await render(blocking);
    expect(result.current.dismissProblem).toBeNull();
    expect(result.current.problem).toEqual(blocking.problem);
  });
});
