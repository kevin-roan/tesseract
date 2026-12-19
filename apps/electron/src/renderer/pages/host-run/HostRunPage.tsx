import { copyText } from "../../components/CopyButton";
import { LogPanel } from "../../components/LogPanel";
import { ActionButton } from "../../components/ActionButton";
import { EmptyState } from "../../components/EmptyState";
import { Notice } from "../../components/Notice";
import { showToast } from "../../components/Toast";
import { useNow } from "../../features/display/hooks/use-now";
import { useVncSession } from "../../features/display/hooks/use-vnc-session";
import { overlayModel } from "../../features/display/model";
import { useHostGate } from "../../features/host-shell/hooks/use-host-gate";
import { useHostRun } from "../../features/host-run/hooks/use-host-run";
import { useHostRunLogs } from "../../features/host-run/hooks/use-host-run-logs";
import { useHostRunForm } from "../../features/host-run/hooks/use-host-run-form";
import { HOST_RUN_LABELS, HOST_RUN_STATE_LABELS } from "../../features/host-run/labels";
import { availableActions, isRunActive, logsText } from "../../features/host-run/model";
import { hostSessionDepsFor } from "../../features/host-run/vnc-deps";
import { DisplayStage } from "../display/DisplayStage";
import { useHostLockHeader } from "../shell/HostLockAction";
import { HostUnlock } from "../shell/HostUnlock";
import { HostRunForm } from "./HostRunForm";
import styles from "./HostRunPage.module.css";

export default function HostRunPage() {
  const host = useHostGate();
  useHostLockHeader({ title: HOST_RUN_LABELS.title, visible: host.access === "ready", onLock: host.lock });
  const { gate } = host;
  return (
    <div className={styles.page}>
      {gate ? (
        <EmptyState
          icon={gate.icon}
          loading={gate.loading}
          title={gate.title}
          message={gate.message}
          actionLabel={gate.actionLabel ?? undefined}
          onAction={gate.action ? host.onAction : undefined}
          secondaryLabel={gate.secondaryLabel ?? undefined}
          onSecondary={gate.secondary ? host.onSecondary : undefined}
        />
      ) : (
        <HostRunBody client={host.client} />
      )}
      <HostUnlock dialog={host.unlockDialog} />
    </div>
  );
}

function HostRunBody({ client }: { client: ReturnType<typeof useHostGate>["client"] }) {
  const form = useHostRunForm();
  const run = useHostRun(client);
  const active = isRunActive(run.run);
  const { session: vnc, state: session, host } = useVncSession(client, active, hostSessionDepsFor);
  const logs = useHostRunLogs(client, run.run?.id ?? null, active);
  const actions = availableActions(run.run);
  const now = useNow(session.phase === "retrying");
  const overlay = active ? overlayModel(session, now) : null;

  const start = () => {
    const request = form.build();
    if (typeof request === "string") showToast(request);
    else run.start(request);
  };

  return (
    <div className={styles.body}>
      <aside className={styles.side}>
        <HostRunForm form={form} disabled={active || run.busy} />
        <div className={styles.actions}>
          {active ? (
            <ActionButton label={HOST_RUN_LABELS.stop} icon="stop" variant="destructive" tooltip={HOST_RUN_LABELS.stopTooltip} busy={run.busy} onClick={run.stop} />
          ) : (
            <ActionButton label={HOST_RUN_LABELS.start} icon="play" variant="primary" tooltip={HOST_RUN_LABELS.startTooltip} busy={run.busy} onClick={start} />
          )}
          {actions.includes("reload") ? (
            <ActionButton label={HOST_RUN_LABELS.reload} icon="refresh" variant="secondary" tooltip={HOST_RUN_LABELS.reloadTooltip} disabled={run.busy} onClick={() => run.act("reload")} />
          ) : null}
          {actions.includes("restart") ? (
            <ActionButton label={HOST_RUN_LABELS.restart} icon="rotate" variant="secondary" tooltip={HOST_RUN_LABELS.restartTooltip} disabled={run.busy} onClick={() => run.act("restart")} />
          ) : null}
          {run.run ? <span className={styles.state}>{HOST_RUN_STATE_LABELS[run.run.state]}</span> : null}
        </div>
        {run.error ? <Notice tone="danger" message={run.error} /> : null}
        {run.run?.error ? <Notice tone="danger" message={run.run.error} /> : null}
      </aside>
      <div className={styles.main}>
        <section className={styles.viewer} aria-label={HOST_RUN_LABELS.screen}>
          {active ? (
            <DisplayStage host={host} attached overlay={overlay} scale={null} viewOnly={false} onOverlayAction={() => vnc.reconnect()} />
          ) : (
            <EmptyState icon="display" title={HOST_RUN_LABELS.noRun} message={HOST_RUN_LABELS.noRunMessage} />
          )}
        </section>
        {run.run ? (
          <LogPanel
            className={styles.logs}
            title={HOST_RUN_LABELS.logs}
            lines={logs.lines}
            emptyLabel={HOST_RUN_LABELS.noLogs}
            minHeight={120}
            action={{ label: HOST_RUN_LABELS.copyLogs, icon: "copy", onClick: () => void copyText(logsText(logs.raw)) }}
          />
        ) : null}
      </div>
    </div>
  );
}
