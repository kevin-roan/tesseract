import { useCallback, useRef, useState } from "react";
import { buildRequest } from "../model";
import type { DefineRow, HostRunForm, HostRunRequest } from "../types";

export interface HostRunFormHandle {
  form: HostRunForm;
  setFolder(folder: string): void;
  setArgs(args: string): void;
  setDefine(id: number, patch: Partial<Pick<DefineRow, "name" | "value">>): void;
  addDefine(): void;
  removeDefine(id: number): void;
  /** The request to send, or the message to show. */
  build(): HostRunRequest | string;
}

export function useHostRunForm(): HostRunFormHandle {
  const nextId = useRef(1);
  const blank = (): DefineRow => ({ id: nextId.current++, name: "", value: "" });
  const [form, setForm] = useState<HostRunForm>(() => ({ folder: "", defines: [blank()], args: "" }));

  const setFolder = useCallback((folder: string) => setForm((current) => ({ ...current, folder })), []);
  const setArgs = useCallback((args: string) => setForm((current) => ({ ...current, args })), []);
  const setDefine = useCallback(
    (id: number, patch: Partial<Pick<DefineRow, "name" | "value">>) =>
      setForm((current) => ({ ...current, defines: current.defines.map((row) => (row.id === id ? { ...row, ...patch } : row)) })),
    [],
  );
  const addDefine = useCallback(() => setForm((current) => ({ ...current, defines: [...current.defines, blank()] })), []);
  const removeDefine = useCallback(
    (id: number) =>
      setForm((current) => {
        const rest = current.defines.filter((row) => row.id !== id);
        return { ...current, defines: rest.length ? rest : [blank()] };
      }),
    [],
  );
  const build = useCallback(() => buildRequest(form), [form]);

  return { form, setFolder, setArgs, setDefine, addDefine, removeDefine, build };
}

