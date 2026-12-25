import { useMemo } from "react";
import { AgentLogo } from "../../../components/AgentLogo";
import { FormDialog, PropertyChips } from "../../../components/FormDialog";
import { SettingsGroup } from "../../../components/PreferenceRows";
import { RadioRows } from "../../../components/RadioRows";
import { Text } from "../../../components/Text";
import { TextArea } from "../../../components/TextArea";
import { HANDOFF_LABELS as L } from "../../../features/agents/labels";
import { AgentModelPicker } from "../shared/AgentModelPicker";
import { EffortPicker } from "../shared/EffortPicker";
import { HANDOFF_FOCUS, HANDOFF_ROWS } from "./constants";
import type { HandoffDialogModel } from "./use-handoff";

export function HandoffDialog({ handoff }: { handoff: HandoffDialogModel }) {
  const { providers, provider, choice } = handoff;
  const choices = useMemo(() => providers.map(({ id, name, agent }) => ({ id, title: name, icon: <AgentLogo agent={agent} /> })), [providers]);
  const name = provider?.name ?? "";
  return (
    <FormDialog
      open={handoff.open}
      title={L.title}
      subtitle={L.body(name)}
      submitLabel={L.confirm}
      cancelLabel={L.cancel}
      busy={handoff.busy}
      submitDisabled={!handoff.canSubmit}
      error={handoff.error}
      onSubmit={handoff.submit}
      onClose={handoff.close}
      initialFocus={HANDOFF_FOCUS}
    >
      <SettingsGroup title={L.providers} listRole="radiogroup">
        <RadioRows choices={choices} value={provider?.id ?? null} busy={handoff.busy} onSelect={handoff.pickProvider} />
      </SettingsGroup>
      <PropertyChips>
        <AgentModelPicker providers={providers} provider={provider} model={choice?.model ?? ""} manage={null} disabled={handoff.busy} onPick={handoff.pick} />
        {provider && choice ? <EffortPicker provider={provider} model={choice.model} value={choice.effort} disabled={handoff.busy} onChange={handoff.setEffort} /> : null}
      </PropertyChips>
      <TextArea aria-label={L.message(name)} rows={HANDOFF_ROWS} value={handoff.message} onChange={handoff.setMessage} />
      {handoff.stopsResume ? (
        <Text variant="caption" color="text-secondary" wrap lines={null}>
          {L.stopsResume}
        </Text>
      ) : null}
    </FormDialog>
  );
}
