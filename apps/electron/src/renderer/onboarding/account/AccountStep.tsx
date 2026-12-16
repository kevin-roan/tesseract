import { ActionButton } from "../../components/ActionButton";
import { PreferenceRow, SettingsGroup } from "../../components/PreferenceRows";
import { ACCOUNT_FORM_LABELS, TAILSCALE_SIGN_IN_LABELS } from "../../features/account/labels";
import { SignInRows } from "../../features/account/SignInRows";
import { ONBOARDING_LABELS } from "../labels";
import { OnboardingFooter } from "../shared/OnboardingFooter";
import { StepHero } from "../shared/StepHero";
import { CheckRow } from "../shell";
import { ACCOUNT_STEP_LABELS as L } from "./labels";
import { useAccountStep } from "./use-account-step";

type AccountStepModel = ReturnType<typeof useAccountStep>;

function TailscaleRows({ step }: { step: AccountStepModel }) {
  const { view, busy, error, run } = step.tailscale;
  if (!view) return null;
  return (
    <SettingsGroup title={L.tailscaleTitle} description={error ?? L.tailscaleGroupDescription}>
      <CheckRow
        title={TAILSCALE_SIGN_IN_LABELS.title}
        subtitle={view.subtitle}
        status={view.tone}
        action={
          view.action
            ? {
                label: view.action === "sign-in" ? TAILSCALE_SIGN_IN_LABELS.signIn : TAILSCALE_SIGN_IN_LABELS.signOut,
                primary: view.action === "sign-in",
                busy,
                onClick: () => run(view.action!),
              }
            : null
        }
      />
      <PreferenceRow title={L.phoneRow} subtitle={L.phoneSubtitle} />
    </SettingsGroup>
  );
}

function AccountRows({ step }: { step: AccountStepModel }) {
  if (step.who) {
    return (
      <SettingsGroup title={L.signedInTitle}>
        <PreferenceRow title={L.accountRow} subtitle={step.persisted ? ACCOUNT_FORM_LABELS.signedIn(step.who) : L.notPersisted} />
        {step.network ? <CheckRow title={L.networkRow} subtitle={step.network.subtitle} status={step.network.status} /> : null}
      </SettingsGroup>
    );
  }
  return (
    <SettingsGroup title={L.signInTitle} description={L.signInDescription}>
      <SignInRows form={step.form} withName disabled={step.loading} />
    </SettingsGroup>
  );
}

export default function AccountStep() {
  const step = useAccountStep();
  return (
    <>
      <StepHero icon="assignee" title={ONBOARDING_LABELS.titles.account} description={step.withAccount ? L.description : L.tailscaleDescription} />
      {step.withAccount ? <AccountRows step={step} /> : <TailscaleRows step={step} />}
      <OnboardingFooter
        start={<ActionButton variant="flat" size="dialog" label={ONBOARDING_LABELS.buttons.back} onClick={step.back} />}
        end={
          step.done ? (
            <ActionButton variant="primary" size="dialog" label={ONBOARDING_LABELS.buttons.continue} onClick={step.next} data-dialog-default="" />
          ) : (
            <ActionButton variant="secondary" size="dialog" label={ONBOARDING_LABELS.buttons.skip} onClick={step.skip} />
          )
        }
      />
    </>
  );
}
