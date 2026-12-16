import { useState } from "react";
import { featureEnabled } from "../../app/runtime";
import { ActionButton } from "../../components/ActionButton";
import { Icon } from "../../components/Icon";
import { Notice } from "../../components/Notice";
import { PreferenceRow, SettingsGroup } from "../../components/PreferenceRows";
import { OnboardingFooter } from "../shared/OnboardingFooter";
import { StepHero } from "../shared/StepHero";
import { CheckRow, useOnboardingNavigation, useOnboardingStateQuery, useSandboxTrack, useSandboxTrackStore, useStatusOverrides } from "../shell";
import { ConnectRemoteDialog } from "./ConnectRemoteDialog";
import { WHAT_HAPPENS_ROWS } from "./constants";
import { WELCOME_LABELS } from "./labels";
import { requirementChecks } from "./model";

export default function WelcomeStep() {
  const navigation = useOnboardingNavigation();
  const query = useOnboardingStateQuery();
  const setStatus = useStatusOverrides((store) => store.set);
  const chooseSandbox = useSandboxTrackStore((store) => store.choose);
  const sandboxFeature = featureEnabled("sandbox");
  const sandbox = useSandboxTrack("welcome");
  const track = sandbox ? "sandbox" : "direct";
  const checks = requirementChecks(query.data?.host ?? null, query.isError);
  const [remoteOpen, setRemoteOpen] = useState(false);
  const start = () => {
    setStatus("welcome", "done");
    navigation.next();
  };
  const addSandbox = () => {
    setStatus("welcome", "done");
    chooseSandbox();
    navigation.goTo("account");
  };
  return (
    <>
      <StepHero icon="whats-new" title={WELCOME_LABELS.title} description={WELCOME_LABELS.description} />
      <SettingsGroup title={WELCOME_LABELS.whatHappens}>
        {WHAT_HAPPENS_ROWS.filter((row) => (!row.track || row.track === track) && (!row.feature || featureEnabled(row.feature))).map((row) => (
          <PreferenceRow
            key={row.id}
            title={WELCOME_LABELS.rows[row.id].title}
            subtitle={WELCOME_LABELS.rows[row.id].subtitle}
            prefix={<Icon name={row.icon} color="text-secondary" />}
          />
        ))}
      </SettingsGroup>
      {sandbox ? (
        <SettingsGroup title={WELCOME_LABELS.requirements}>
          {checks.map((check, index) => (
            <CheckRow key={check.id} index={index} title={check.title} subtitle={check.subtitle} status={check.status} />
          ))}
        </SettingsGroup>
      ) : !sandboxFeature ? (
        <Notice tone="warning" title={WELCOME_LABELS.isolationTitle} message={WELCOME_LABELS.isolationHost} />
      ) : (
        <>
          <Notice tone="warning" title={WELCOME_LABELS.isolationTitle} message={WELCOME_LABELS.isolation} />
          <SettingsGroup title={WELCOME_LABELS.sandboxGroup}>
            <PreferenceRow
              title={WELCOME_LABELS.sandboxTitle}
              subtitle={WELCOME_LABELS.sandboxSubtitle}
              prefix={<Icon name="sandbox" color="text-secondary" />}
              suffix={<ActionButton variant="secondary" size="sm" label={WELCOME_LABELS.sandboxAction} onClick={addSandbox} />}
            />
          </SettingsGroup>
        </>
      )}
      <OnboardingFooter
        start={
          sandboxFeature ? (
            <ActionButton variant="flat" size="dialog" icon="sandbox" label={WELCOME_LABELS.connectExisting} onClick={() => setRemoteOpen(true)} />
          ) : undefined
        }
        end={<ActionButton variant="primary" size="dialog" label={WELCOME_LABELS.getStarted} onClick={start} />}
      />
      <ConnectRemoteDialog open={remoteOpen} onClose={() => setRemoteOpen(false)} />
    </>
  );
}
