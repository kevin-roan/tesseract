import { ActionButton } from "../../../components/ActionButton";
import { ChoiceDropdown } from "../../../components/ChoiceDropdown";
import { DialogPane, DialogPanes } from "../../../components/DialogShell";
import { FieldGroup, FormDialog, TitleEntry } from "../../../components/FormDialog";
import { Notice } from "../../../components/Notice";
import { SwitchTile } from "../../../components/SwitchTile";
import { Text } from "../../../components/Text";
import { ACTION_PRESETS, NOTIFY_ICONS, NOTIFY_KEYS, PRESET_ICONS, VERDICT_DIALOG_SIZE } from "../../../features/verdicts/constants";
import { useVerdictForm } from "../../../features/verdicts/hooks/use-verdict-form";
import { VERDICT_FORM_LABELS as L } from "../../../features/verdicts/labels";
import { projectChoices } from "../../../features/verdicts/model";
import { ActionDraftRow } from "./ActionDraftRow";
import { ChatPicker } from "./ChatPicker";
import styles from "./VerdictDialog.module.css";

export function VerdictDialog() {
  const model = useVerdictForm();
  const { form, errors } = model;
  const hasActions = form.actions.length > 0;
  return (
    <FormDialog
      {...VERDICT_DIALOG_SIZE}
      flush
      open={model.open}
      title={model.mode === "edit" ? L.editTitle : L.createTitle}
      initialFocus={{ selector: "[data-autofocus]" }}
      submitLabel={model.mode === "edit" ? L.save : L.create}
      onSubmit={model.submit}
      onClose={model.close}
      busy={model.busy}
      footerStart={
        <Text variant="caption" color="text-secondary" tabular>
          {L.summary(form.runIds.length, form.actions.length)}
        </Text>
      }
      footerEnd={<ActionButton variant="flat" size="dialog" label={L.cancel} onClick={model.close} />}
    >
      <DialogPanes>
        <DialogPane kind="side" scroll={false}>
          <ChatPicker
            key={model.session}
            choices={model.choices}
            selected={form.runIds}
            names={model.names}
            initialProject={model.sharedProjectId}
            error={errors.runIds}
            onToggle={model.toggleChat}
            onClear={model.clearChats}
          />
        </DialogPane>

        <DialogPane>
          {model.error ? <Notice tone="danger" message={model.error} /> : null}
          <FieldGroup errors={[errors.name]}>
            <TitleEntry
              data-autofocus=""
              aria-label={L.name}
              placeholder={model.namePlaceholder || L.namePlaceholder}
              value={model.name}
              error={Boolean(errors.name)}
              onChange={(event) => model.setName(event.target.value)}
            />
          </FieldGroup>

          <FieldGroup title={L.notify}>
            <div className={styles.notify}>
              {NOTIFY_KEYS.map((key) => (
                <SwitchTile key={key} icon={NOTIFY_ICONS[key]} label={L.notifyOptions[key]} checked={form.notify[key]} onChange={() => model.toggleNotify(key)} />
              ))}
            </div>
          </FieldGroup>

          <FieldGroup
            title={L.actions}
            description={hasActions ? L.actionsHint : L.actionsEmpty}
            trailing={
              model.pickProject && hasActions ? (
                <div className={styles.scope}>
                  <Text variant="caption" color="text-secondary">
                    {L.project}
                  </Text>
                  <ChoiceDropdown
                    redact
                    ariaLabel={L.project}
                    options={projectChoices(model.projects, model.actionProjectId)}
                    value={model.actionProjectId ?? ""}
                    onChange={(id) => id && model.setActionProjectId(id)}
                  />
                </div>
              ) : null
            }
          >
            <div className={styles.presets}>
              {ACTION_PRESETS.map((preset) => (
                <ActionButton key={preset} size="sm" className={styles.preset} icon={PRESET_ICONS[preset]} label={L.presets[preset]} onClick={() => model.addAction(preset)} />
              ))}
            </div>
            {errors.project ? (
              <div role="alert">
                <Text variant="caption" color="danger">
                  {errors.project}
                </Text>
              </div>
            ) : null}
            {form.actions.map((draft, index) => (
              <ActionDraftRow
                key={draft.key}
                draft={draft}
                index={index}
                count={form.actions.length}
                project={model.actionProject}
                suggestions={model.suggestions}
                error={errors[draft.key]}
                onPatch={model.patchAction}
                onMove={model.moveAction}
                onRemove={model.removeAction}
              />
            ))}
            {hasActions ? <SwitchTile label={L.requireSuccess} checked={form.requireSuccess} onChange={model.setRequireSuccess} /> : null}
          </FieldGroup>
        </DialogPane>
      </DialogPanes>
    </FormDialog>
  );
}
