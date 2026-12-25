import { useForkLookup } from "../../agents/hooks/use-fork-lookup";
import type { Project, VerdictNotify } from "@tesseract/protocol";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { describeError } from "../../../app/connection";
import { useApiClient } from "../../../app/data";
import { useNavigateTo } from "../../../app/navigation";
import { useSubmitAction } from "../../../components/FormDialog";
import { showToast } from "../../../components/Toast";
import { projectNames, type ProjectNames } from "../../agents/model";
import { useWorkspaceProjects, useWorkspaceRuns } from "../../projects/hooks/use-workspace";
import { useVerdictDialog, type VerdictDialogTarget } from "../dialog-store";
import { VERDICT_FORM_LABELS, VERDICTS_LABELS } from "../labels";
import {
  chatChoices,
  commandSuggestions,
  createDraft,
  defaultVerdictName,
  emptyVerdictForm,
  formToCreate,
  formToUpdate,
  moveItem,
  patchDraft,
  sharedProjectId,
  verdictActionProjectId,
  verdictChatChoices,
  verdictToForm,
} from "../model";
import { useChatSelection } from "../selection-store";
import type { ActionDraft, ActionPreset, ChatChoice, FormErrors, NotifyKey, VerdictForm } from "../types";
import { useVerdicts } from "./use-verdicts";
import { useVerdictsCache } from "./use-verdicts-cache";

const NO_ERRORS: FormErrors = {};

export interface VerdictFormModel {
  open: boolean;
  mode: VerdictDialogTarget["mode"];
  form: VerdictForm;
  name: string;
  namePlaceholder: string;
  /** Changes when the form is filled anew, so the chat list starts over with it. */
  session: number;
  choices: ChatChoice[];
  names: ProjectNames;
  /** The project every chat belongs to; null when they span several or have none. */
  sharedProjectId: string | null;
  projects: readonly Project[];
  actionProject: Project | null;
  actionProjectId: string | null;
  /** The chats share no project: the user picks where the actions run. */
  pickProject: boolean;
  suggestions: string[];
  errors: FormErrors;
  error: string | null;
  busy: boolean;
  setName(name: string): void;
  toggleChat(id: string): void;
  clearChats(): void;
  toggleNotify(key: NotifyKey): void;
  setRequireSuccess(value: boolean): void;
  setActionProjectId(id: string): void;
  addAction(preset: ActionPreset): void;
  patchAction(key: string, patch: Partial<ActionDraft>): void;
  moveAction(index: number, delta: number): void;
  removeAction(key: string): void;
  submit(): void;
  close(): void;
}

export function useVerdictForm(): VerdictFormModel {
  const { target, token, close } = useVerdictDialog();
  const client = useApiClient();
  const cache = useVerdictsCache();
  const navigateTo = useNavigateTo();
  const clearSelection = useChatSelection((store) => store.clear);
  const { projects } = useWorkspaceProjects();
  const runs = useWorkspaceRuns();
  const { verdicts } = useVerdicts();
  const submitAction = useSubmitAction();
  const [held, setHeld] = useState<VerdictDialogTarget | null>(target);
  if (target && target !== held) setHeld(target);
  const current = target ?? held;
  const editing = current?.mode === "edit" ? (verdicts?.find((verdict) => verdict.id === current.verdictId) ?? null) : null;

  const nextKey = useRef(0);
  const key = useCallback(() => `action-${(nextKey.current += 1)}`, []);
  const [form, setForm] = useState<VerdictForm>(() => emptyVerdictForm([], ""));
  const [session, setSession] = useState(token);
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [projectChoice, setProjectChoice] = useState<string | null>(null);
  const [errors, setErrors] = useState<FormErrors>(NO_ERRORS);

  const names = useMemo(() => projectNames(projects), [projects]);
  const forkOf = useForkLookup();
  const known = useMemo(() => {
    const byId = new Map<string, ChatChoice>();
    for (const choice of verdictChatChoices(editing?.chats ?? [])) byId.set(choice.id, choice);
    for (const choice of chatChoices(runs, forkOf)) byId.set(choice.id, choice);
    return byId;
  }, [runs, editing, forkOf]);

  const { reset } = submitAction;
  useEffect(() => {
    if (!target) return;
    reset();
    setErrors(NO_ERRORS);
    setSession(token);
    if (target.mode === "create") {
      setForm(emptyVerdictForm(target.runIds, ""));
      setNameDraft(null);
      setProjectChoice(null);
      return;
    }
    if (!editing) return;
    setForm(verdictToForm(editing, key));
    setNameDraft(editing.name);
    setProjectChoice(verdictActionProjectId(editing));
  }, [token]);

  const chats = useMemo(
    () => form.runIds.map((id) => known.get(id) ?? { id, title: VERDICT_FORM_LABELS.untitledChat, projectId: null, running: false, errored: false, activeAt: null }),
    [form.runIds, known],
  );
  const choices = useMemo(() => [...chats.filter((chat) => !known.has(chat.id)), ...known.values()], [chats, known]);
  const shared = sharedProjectId(chats);
  const actionProjectId = shared ?? projectChoice;
  const actionProject = (projects ?? []).find((project) => project.id === actionProjectId) ?? null;
  const namePlaceholder = defaultVerdictName(chats, names);
  const name = nameDraft ?? namePlaceholder;

  const update = useCallback((fn: (form: VerdictForm) => VerdictForm) => {
    setForm(fn);
    setErrors(NO_ERRORS);
  }, []);

  const submit = useCallback(() => {
    const scope = { actionProjectId, sharedProjectId: shared };
    const filled = { ...form, name };
    if (current?.mode === "edit") {
      const result = formToUpdate(filled, scope);
      setErrors(result.errors);
      if (!result.body || !client) return;
      const body = result.body;
      void submitAction
        .run(async () => {
          cache.upsert(await client.updateVerdict(current.verdictId, body));
          close();
        }, describeError)
        .catch(() => undefined);
      return;
    }
    const result = formToCreate(filled, scope);
    setErrors(result.errors);
    if (!result.body || !client) return;
    const body = result.body;
    void submitAction
      .run(async () => {
        const verdict = await client.createVerdict(body);
        cache.upsert(verdict);
        clearSelection();
        close();
        showToast(VERDICTS_LABELS.created(verdict.name), {
          action: { label: VERDICTS_LABELS.title, run: () => navigateTo("verdicts", { verdictId: verdict.id }) },
        });
      }, describeError)
      .catch(() => undefined);
  }, [actionProjectId, shared, form, name, current, client, submitAction, cache, close, clearSelection, navigateTo]);

  return {
    open: target !== null,
    mode: current?.mode ?? "create",
    form,
    name,
    namePlaceholder,
    session,
    choices,
    names,
    sharedProjectId: shared,
    projects: projects ?? [],
    actionProject,
    actionProjectId,
    pickProject: shared === null,
    suggestions: commandSuggestions(actionProject),
    errors,
    error: submitAction.error,
    busy: submitAction.busy,
    setName: (value) => {
      setNameDraft(value);
      setErrors(NO_ERRORS);
    },
    toggleChat: (id) =>
      update((state) => ({
        ...state,
        runIds: state.runIds.includes(id) ? state.runIds.filter((entry) => entry !== id) : [...state.runIds, id],
      })),
    clearChats: () => update((state) => ({ ...state, runIds: [] })),
    toggleNotify: (notifyKey) =>
      update((state) => ({ ...state, notify: { ...state.notify, [notifyKey]: !state.notify[notifyKey] } as VerdictNotify })),
    setRequireSuccess: (value) => update((state) => ({ ...state, requireSuccess: value })),
    setActionProjectId: (id) => {
      setProjectChoice(id);
      setErrors(NO_ERRORS);
    },
    addAction: (preset) => update((state) => ({ ...state, actions: [...state.actions, createDraft(preset, key(), actionProject)] })),
    patchAction: (draftKey, patch) => update((state) => ({ ...state, actions: patchDraft(state.actions, draftKey, patch) })),
    moveAction: (index, delta) => update((state) => ({ ...state, actions: moveItem(state.actions, index, delta) })),
    removeAction: (draftKey) => update((state) => ({ ...state, actions: state.actions.filter((draft) => draft.key !== draftKey) })),
    submit,
    close,
  };
}
