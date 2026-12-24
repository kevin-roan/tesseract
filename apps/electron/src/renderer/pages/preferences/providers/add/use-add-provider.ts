import type { CreateProvider, Provider } from "@tesseract/protocol";
import { useState } from "react";
import { describeError } from "../../../../app/connection";
import { useResetOnOpen, useSubmitAction } from "../../../../components/FormDialog";
import { configFromText } from "../model";
import { addErrors, createBody, EMPTY_ADD_FORM, formId, type AddErrors, type AddForm } from "./model";

export interface AddProviderOptions {
  open: boolean;
  providers: readonly Provider[];
  onCreate(body: CreateProvider & { id: string }): Promise<void>;
  onClose(): void;
}

const NO_ERRORS: AddErrors = {};

export function useAddProvider({ open, providers, onCreate, onClose }: AddProviderOptions) {
  const [form, setForm] = useState<AddForm>(EMPTY_ADD_FORM);
  const [checked, setChecked] = useState(false);
  const submission = useSubmitAction();
  const errors = addErrors(form, providers);

  useResetOnOpen(open, () => {
    setForm(EMPTY_ADD_FORM);
    setChecked(false);
    submission.reset();
  });

  const submit = async () => {
    if (Object.keys(errors).length > 0) {
      setChecked(true);
      return;
    }
    const body = createBody(form, providers, configFromText(form.agent, form));
    if (await submission.run(() => onCreate(body), describeError)) onClose();
  };

  return {
    form,
    id: formId(form, providers),
    errors: checked ? errors : NO_ERRORS,
    edit: (patch: Partial<AddForm>) => setForm((current) => ({ ...current, ...patch })),
    submit: () => void submit(),
    busy: submission.busy,
    error: submission.error,
  };
}
