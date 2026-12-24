import { PROVIDER_DRIVERS } from "@tesseract/protocol";
import type { Ref } from "react";
import { ModelsGroup } from "../models/ModelsGroup";
import { ApiKeyGroup } from "./ApiKeyGroup";
import { ClaudeAccountsGroup } from "./ClaudeAccountsGroup";
import { EnvGroup } from "./EnvGroup";
import { IdentityGroup } from "./IdentityGroup";
import { RemoveGroup } from "./RemoveGroup";
import { RuntimeGroup } from "./RuntimeGroup";
import { StatusGroup } from "./StatusGroup";
import type { ProviderGroupProps } from "./types";
import styles from "./Editor.module.css";

export function ProviderDetails({ provider, editor, ref }: ProviderGroupProps & { ref?: Ref<HTMLElement> }) {
  const driver = PROVIDER_DRIVERS[provider.agent];
  return (
    <article ref={ref} aria-label={provider.name} className={styles.details}>
      <StatusGroup provider={provider} editor={editor} />
      {provider.agent === "claude" ? <ClaudeAccountsGroup /> : null}
      {driver.apiKeyEnv ? <ApiKeyGroup provider={provider} editor={editor} variable={driver.apiKeyEnv} /> : null}
      {provider.builtIn ? null : <IdentityGroup provider={provider} editor={editor} />}
      <RuntimeGroup provider={provider} editor={editor} />
      <EnvGroup provider={provider} editor={editor} />
      <ModelsGroup provider={provider} editor={editor} />
      <RemoveGroup provider={provider} editor={editor} />
    </article>
  );
}
