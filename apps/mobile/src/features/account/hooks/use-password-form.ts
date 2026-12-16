import { useCallback, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import type { SetPassword } from "@tesseract/protocol";

import { accountApi } from "../api/client";
import { AccountApiError, describeAccountError, isUnauthorized } from "../api/errors";
import { ACCOUNT_ERRORS, PASSWORD_COPY } from "../utils/content";
import {
  EMPTY_PASSWORD_DRAFT,
  isCurrentPasswordProblem,
  validateSetPassword,
  type PasswordDraft,
  type PasswordErrors,
  type PasswordField,
} from "../utils/password";
import { useAccountSession } from "./use-account-session";

/** "Set password" for Apple-only accounts, "Change password" once the account has one (`POST /v1/me/password`). */
export function usePasswordForm() {
  const { token, account } = useAccountSession();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<PasswordDraft>(EMPTY_PASSWORD_DRAFT);
  const [errors, setErrors] = useState<PasswordErrors>({});
  const [askCurrent, setAskCurrent] = useState(false);
  const [saved, setSaved] = useState(false);
  const hasPassword = account?.provider === "password";
  const needsCurrent = hasPassword || askCurrent;

  const mutation = useMutation({
    mutationFn: (body: SetPassword) => accountApi().setPassword(token as string, body),
  });
  const { mutateAsync, reset } = mutation;

  const setField = useCallback((field: PasswordField, value: string) => {
    setDraft((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  }, []);

  const start = useCallback(() => {
    reset();
    setSaved(false);
    setErrors({});
    setDraft(EMPTY_PASSWORD_DRAFT);
    setOpen(true);
  }, [reset]);

  const cancel = useCallback(() => {
    reset();
    setOpen(false);
    setErrors({});
    setDraft(EMPTY_PASSWORD_DRAFT);
  }, [reset]);

  const submit = useCallback(async () => {
    const result = validateSetPassword(draft, needsCurrent);
    setErrors(result.ok ? {} : result.errors);
    if (!result.ok || !token) return;
    reset();
    try {
      await mutateAsync(result.value);
      setOpen(false);
      setDraft(EMPTY_PASSWORD_DRAFT);
      setSaved(true);
    } catch (error) {
      if (error instanceof AccountApiError && !isUnauthorized(error) && isCurrentPasswordProblem(error.status, error.code)) {
        setAskCurrent(true);
        setErrors({ currentPassword: needsCurrent ? ACCOUNT_ERRORS.currentPasswordWrong : ACCOUNT_ERRORS.currentPasswordRequired });
      }
    }
  }, [draft, needsCurrent, token, mutateAsync, reset]);

  const fieldError = errors.currentPassword ?? errors.newPassword;
  const failure = mutation.error && !fieldError ? describeAccountError(mutation.error) : null;

  return {
    title: hasPassword ? PASSWORD_COPY.change : PASSWORD_COPY.set,
    hint: hasPassword ? PASSWORD_COPY.changeHint : PASSWORD_COPY.setHint,
    open,
    draft,
    errors,
    needsCurrent,
    saving: mutation.isPending,
    saved,
    message: failure,
    setField,
    start,
    cancel,
    submit,
  };
}

export type PasswordFormState = ReturnType<typeof usePasswordForm>;
