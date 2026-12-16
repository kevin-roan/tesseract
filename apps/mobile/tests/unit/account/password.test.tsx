import { act, renderHook } from "@testing-library/react-native";

import { AccountApiError } from "@/features/account/api/errors";
import { usePasswordForm } from "@/features/account/hooks/use-password-form";
import { useAccountStore } from "@/features/account/store/account-store";
import { ACCOUNT_ERRORS, PASSWORD_COPY } from "@/features/account/utils/content";
import { validateSetPassword } from "@/features/account/utils/password";

import { createTestQueryClient, createWrapper } from "../sandbox/helpers";
import { sampleSession } from "./fixtures";

const mockApi = { setPassword: jest.fn() };

jest.mock("@/features/account/api/client", () => ({ accountApi: () => mockApi }));

const appleSession = { ...sampleSession, account: { ...sampleSession.account, provider: "apple" as const, email: null } };
const wrapper = () => createWrapper(createTestQueryClient());

beforeEach(() => {
  mockApi.setPassword.mockReset().mockResolvedValue(undefined);
  useAccountStore.setState({ session: sampleSession, hydrated: true });
});

describe("validateSetPassword", () => {
  it("asks for the current password only when needed", () => {
    expect(validateSetPassword({ currentPassword: "", newPassword: "0123456789" }, false)).toEqual({
      ok: true,
      value: { newPassword: "0123456789" },
    });
    expect(validateSetPassword({ currentPassword: "", newPassword: "short" }, true)).toEqual({
      ok: false,
      errors: { currentPassword: ACCOUNT_ERRORS.currentPasswordRequired, newPassword: ACCOUNT_ERRORS.password },
    });
    expect(validateSetPassword({ currentPassword: "old", newPassword: "0123456789" }, true)).toEqual({
      ok: true,
      value: { currentPassword: "old", newPassword: "0123456789" },
    });
  });
});

describe("usePasswordForm", () => {
  it("sets a first password on an Apple account without the current one", async () => {
    useAccountStore.setState({ session: appleSession, hydrated: true });
    const { result } = await renderHook(() => usePasswordForm(), { wrapper: wrapper() });
    expect(result.current.title).toBe(PASSWORD_COPY.set);
    expect(result.current.needsCurrent).toBe(false);
    await act(async () => result.current.start());
    await act(async () => result.current.setField("newPassword", "0123456789"));
    await act(async () => result.current.submit());
    expect(mockApi.setPassword).toHaveBeenCalledWith(sampleSession.token, { newPassword: "0123456789" });
    expect(result.current).toMatchObject({ open: false, saved: true });
  });

  it("changes a password with the current one and flags a wrong one", async () => {
    mockApi.setPassword.mockRejectedValueOnce(new AccountApiError(401, "invalid_credentials", "wrong"));
    const { result } = await renderHook(() => usePasswordForm(), { wrapper: wrapper() });
    expect(result.current.title).toBe(PASSWORD_COPY.change);
    await act(async () => result.current.start());
    await act(async () => {
      result.current.setField("currentPassword", "nope");
      result.current.setField("newPassword", "0123456789");
    });
    await act(async () => result.current.submit());
    expect(mockApi.setPassword).toHaveBeenCalledWith(sampleSession.token, { currentPassword: "nope", newPassword: "0123456789" });
    expect(result.current.errors.currentPassword).toBe(ACCOUNT_ERRORS.currentPasswordWrong);
    expect(result.current.open).toBe(true);
  });

  it("asks an Apple account for its current password when the service says it has one", async () => {
    useAccountStore.setState({ session: appleSession, hydrated: true });
    mockApi.setPassword.mockRejectedValueOnce(new AccountApiError(400, "bad_request", "current password required"));
    const { result } = await renderHook(() => usePasswordForm(), { wrapper: wrapper() });
    await act(async () => result.current.start());
    await act(async () => result.current.setField("newPassword", "0123456789"));
    await act(async () => result.current.submit());
    expect(result.current.needsCurrent).toBe(true);
    expect(result.current.errors.currentPassword).toBe(ACCOUNT_ERRORS.currentPasswordRequired);
  });

  it("shows other failures as a message", async () => {
    mockApi.setPassword.mockRejectedValueOnce(new AccountApiError(429, "rate_limited", "slow"));
    const { result } = await renderHook(() => usePasswordForm(), { wrapper: wrapper() });
    await act(async () => result.current.start());
    await act(async () => {
      result.current.setField("currentPassword", "old");
      result.current.setField("newPassword", "0123456789");
    });
    await act(async () => result.current.submit());
    expect(result.current.message).toBe(ACCOUNT_ERRORS.rateLimited);
  });
});
