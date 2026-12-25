import { ForkedFrom } from "../../../components/ForkedFrom";
import { useState } from "react";
import { ActionButton } from "../../../components/ActionButton";
import { Checkbox } from "../../../components/Checkbox";
import { Chip } from "../../../components/Chip";
import { ChoiceDropdown } from "../../../components/ChoiceDropdown";
import { FieldGroup, FormDialog, TitleEntry } from "../../../components/FormDialog";
import { IconButton } from "../../../components/IconButton";
import { Text } from "../../../components/Text";
import { ACTION_PRESETS, NOTIFY_ICONS, NOTIFY_KEYS, PRESET_ICONS, VERDICT_DIALOG_WIDTH } from "../../../features/verdicts/constants";
import { useVerdictForm } from "../../../features/verdicts/hooks/use-verdict-form";
import { VERDICT_FORM_LABELS as L } from "../../../features/verdicts/labels";
import { projectChoices } from "../../../features/verdicts/model";
import { StatusIndicator } from "../StatusIndicator";
import { ActionDraftRow } from "./ActionDraftRow";
import { ChatPickerDialog } from "./ChatPickerDialog";
import styles from "./VerdictDialog.module.css";

export function VerdictDialog() {
  const model = useVerdictForm();
  const [picking, setPicking] = useState(false);
  const { form, errors } = model;
  return (
    <>
      <FormDialog
        open={model.open}
        title={model.mode === "edit" ? L.editTitle : L.createTitle}
        width={VERDICT_DIALOG_WIDTH}
        submitLabel={model.mode === "edit" ? L.save : L.create}
        cancelLabel={L.cancel}
        onSubmit={model.submit}
        onClose={model.close}
        error={model.error}
        busy={model.busy}
      >
        <FieldGroup errors={[errors.name]}>
          <TitleEntry
            autoFocus
            aria-label={L.name}
            placeholder={model.namePlaceholder || L.namePlaceholder}
            value={model.name}
            error={Boolean(errors.name)}
            onChange={(event) => model.setName(event.target.value)}
          />
        </FieldGroup>

        <FieldGroup title={L.chats} errors={[errors.runIds]}>
          <div className={styles.chats}>
            {model.chats.map((chat) => (
              <div key={chat.id} className={styles.chat}>
                <StatusIndicator tone={chat.running ? "info" : "neutral"} busy={chat.running} />
                <Text variant="bodySmall" className={styles.grow} title={chat.title}>
                  {chat.title}
                </Text>
                <ForkedFrom fork={chat.fork} className={styles.fork} />
                <IconButton icon="close" iconSize={14} size={22} label={L.removeChat(chat.title)} onClick={() => model.removeChat(chat.id)} />
              </div>
            ))}
          </div>
          {model.choices.length > 0 ? (
            <div>
              <ActionButton size="sm" variant="flat" icon="add" label={L.addChat} onClick={() => setPicking(true)} />
            </div>
          ) : null}
        </FieldGroup>

        <FieldGroup title={L.notify}>
          <div className={styles.chips}>
            {NOTIFY_KEYS.map((key) => (
              <Chip key={key} icon={NOTIFY_ICONS[key]} label={L.notifyOptions[key]} selected={form.notify[key]} onClick={() => model.toggleNotify(key)} />
            ))}
          </div>
        </FieldGroup>

        <FieldGroup title={L.actions} description={form.actions.length > 0 ? L.actionsHint : null} errors={[errors.project]}>
          {model.pickProject && form.actions.length > 0 ? (
            <div className={styles.inline}>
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
          <div className={styles.chips}>
            {ACTION_PRESETS.map((preset) => (
              <Chip key={preset} kind="button" size="suggestion" icon={PRESET_ICONS[preset]} label={L.presets[preset]} onClick={() => model.addAction(preset)} />
            ))}
          </div>
          {form.actions.length > 0 ? <Checkbox label={L.requireSuccess} checked={form.requireSuccess} onChange={model.setRequireSuccess} /> : null}
        </FieldGroup>
      </FormDialog>
      <ChatPickerDialog
        open={model.open && picking}
        choices={model.choices}
        selected={form.runIds}
        names={model.names}
        initialProject={model.sharedProjectId}
        onToggle={model.toggleChat}
        onClose={() => setPicking(false)}
      />
    </>
  );
}
