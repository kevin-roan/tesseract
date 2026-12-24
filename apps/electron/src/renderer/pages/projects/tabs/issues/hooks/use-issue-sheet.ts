import type { AgentRunChoice, DispatchIssue, Issue, IssuePriority, IssueStatus } from "@tesseract/protocol";
import { useCallback, useMemo, useState } from "react";
import { assigneeUpdate } from "../../../../../features/issues/model";
import type { AssigneeValue } from "../../../../../features/issues/types";
import { descriptionUpdate, titleUpdate } from "../model";
import type { IssueActions } from "./use-issue-actions";
import { useIssueDetail } from "./use-issue-detail";

export function useIssueSheet(issue: Issue | null, actions: IssueActions, onClose: () => void) {
  const id = issue?.id ?? null;
  const { detail } = useIssueDetail(id);
  const [comment, setComment] = useState("");
  const [sending, setSending] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const setters = useMemo(() => {
    const update = (patch: Parameters<IssueActions["update"]>[1] | null) => {
      if (id && patch) void actions.update(id, patch);
    };
    return {
      title: (value: string) => issue && update(titleUpdate(issue, value)),
      description: (value: string) => issue && update(descriptionUpdate(issue, value)),
      status: (status: IssueStatus) => update({ status }),
      priority: (priority: IssuePriority) => update({ priority }),
      assignee: (value: AssigneeValue) => update(assigneeUpdate(value)),
      runWith: (runWith: AgentRunChoice) => update({ runWith }),
      labels: (labels: string[]) => update({ labels }),
      project: (projectId: string | null) => update({ projectId }),
    };
  }, [id, issue, actions]);

  const dispatch = useCallback((choice: DispatchIssue) => {
    if (id) void actions.dispatch(id, choice);
  }, [id, actions]);

  const send = useCallback(
    async (body: string) => {
      if (!id || sending) return false;
      setSending(true);
      try {
        const sent = await actions.comment(id, body);
        if (sent) setComment("");
        return sent;
      } finally {
        setSending(false);
      }
    },
    [id, sending, actions],
  );

  const confirmDelete = useCallback(async () => {
    if (id && (await actions.remove(id))) onClose();
  }, [id, actions, onClose]);

  return {
    comments: detail?.comments ?? null,
    set: setters,
    dispatch,
    comment,
    setComment,
    sending,
    send,
    confirmingDelete,
    askDelete: () => setConfirmingDelete(true),
    cancelDelete: () => setConfirmingDelete(false),
    confirmDelete,
  };
}
