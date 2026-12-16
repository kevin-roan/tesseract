import { AccountPasswordSchema, type SetPassword } from "@tesseract/protocol";

import { ACCOUNT_ERRORS } from "./content";

export type PasswordField = "currentPassword" | "newPassword";

export type PasswordDraft = Record<PasswordField, string>;

export type PasswordErrors = Partial<Record<PasswordField, string>>;

export const EMPTY_PASSWORD_DRAFT: PasswordDraft = { currentPassword: "", newPassword: "" };

export type PasswordValidation = { ok: true; value: SetPassword } | { ok: false; errors: PasswordErrors };

/** `currentPassword` is sent only when the account already has one (`needsCurrent`). */
export function validateSetPassword(draft: PasswordDraft, needsCurrent: boolean): PasswordValidation {
  const errors: PasswordErrors = {};
  const password = AccountPasswordSchema.safeParse(draft.newPassword);
  if (needsCurrent && !draft.currentPassword) errors.currentPassword = ACCOUNT_ERRORS.currentPasswordRequired;
  if (!password.success) errors.newPassword = ACCOUNT_ERRORS.password;
  if (!password.success || errors.currentPassword) return { ok: false, errors };
  return {
    ok: true,
    value: needsCurrent ? { currentPassword: draft.currentPassword, newPassword: password.data } : { newPassword: password.data },
  };
}

const CURRENT_PASSWORD_STATUSES = new Set([400, 401, 403]);

/** The service refused the change because the account already has a password this form did not ask for, or it was wrong. */
export function isCurrentPasswordProblem(status: number, code: string): boolean {
  return code === "invalid_credentials" || (CURRENT_PASSWORD_STATUSES.has(status) && code !== "rate_limited" && code !== "unauthorized");
}
