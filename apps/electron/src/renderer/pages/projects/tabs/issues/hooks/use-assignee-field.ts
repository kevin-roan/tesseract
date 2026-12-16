import { useCallback, useMemo, useState, type KeyboardEvent } from "react";
import { NEW_PERSON_CHOICE } from "../../../../../features/issues/constants";
import { assigneeChoiceId, assigneeChoices, assigneeFromChoice, personValue, sameAssignee } from "../../../../../features/issues/model";
import type { AssigneeValue } from "../../../../../features/issues/types";

export function useAssigneeField(value: AssigneeValue, people: readonly string[], onChange: (value: AssigneeValue) => void) {
  const [naming, setNaming] = useState(false);
  const [text, setText] = useState("");
  const options = useMemo(() => assigneeChoices(people, value), [people, value]);

  const apply = useCallback(
    (next: AssigneeValue) => {
      if (!sameAssignee(next, value)) onChange(next);
    },
    [value, onChange],
  );

  const pick = useCallback(
    (id: string) => {
      const next = assigneeFromChoice(id);
      if (next === null) {
        setText("");
        setNaming(true);
        return;
      }
      setNaming(false);
      apply(next);
    },
    [apply],
  );

  const commit = useCallback(() => {
    setNaming(false);
    const next = personValue(text);
    if (next) apply(next);
  }, [text, apply]);

  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key === "Enter") {
        event.preventDefault();
        event.stopPropagation();
        commit();
      } else if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setNaming(false);
      }
    },
    [commit],
  );

  return { options, selected: naming ? NEW_PERSON_CHOICE : assigneeChoiceId(value), naming, text, setText, pick, commit, onKeyDown };
}
