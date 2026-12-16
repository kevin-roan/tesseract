import { ActionButton } from "../../components/ActionButton";
import { EntryRow, ExpanderRow, PreferenceRow } from "../../components/PreferenceRows";
import type { SignInForm } from "./hooks/use-sign-in";
import { ACCOUNT_FORM_LABELS as L } from "./labels";
import styles from "./SignInRows.module.css";

export interface SignInRowsProps {
  form: SignInForm;
  disabled?: boolean;
  /** Show the name field (sign-up in Settings › Account). */
  withName?: boolean;
}

/** Email and password rows with Sign in / Create account, the account server under Advanced; goes inside a SettingsGroup. */
export function SignInRows({ form, disabled = false, withName = false }: SignInRowsProps) {
  const off = disabled || form.busy;
  const message = form.error ?? (form.configured ? null : L.notConfigured);
  return (
    <>
      <EntryRow title={L.email.title} type="email" autoComplete="username" placeholder={L.email.placeholder} value={form.email} disabled={off} onChange={form.setEmail} />
      <EntryRow
        title={L.password.title}
        password
        autoComplete="current-password"
        value={form.password}
        disabled={off}
        onChange={form.setPassword}
        onActivate={() => {
          if (form.canSubmit) void form.signIn();
        }}
      />
      {withName ? (
        <EntryRow title={L.displayName.title} placeholder={L.displayName.placeholder} value={form.displayName} disabled={off} onChange={form.setDisplayName} />
      ) : null}
      <PreferenceRow
        title={message ?? ""}
        className={message ? styles.error : undefined}
        suffix={
          <span className={styles.actions}>
            <ActionButton label={L.signUp} size="sm" disabled={off || !form.canSubmit} onClick={() => void form.signUp()} />
            <ActionButton label={L.signIn} size="sm" variant="primary" busy={form.busy} disabled={off || !form.canSubmit} onClick={() => void form.signIn()} />
          </span>
        }
      />
      <ExpanderRow title={L.advanced.title} subtitle={L.advanced.subtitle(form.serverUrl)} defaultExpanded={form.customServer}>
        <EntryRow
          title={L.server.title}
          type="url"
          placeholder={L.server.placeholder}
          value={form.server}
          disabled={off}
          onChange={form.setServer}
          onBlur={() => void form.saveServer()}
        />
      </ExpanderRow>
    </>
  );
}
