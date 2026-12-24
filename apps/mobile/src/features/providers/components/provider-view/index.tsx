import { ArrowClockwiseIcon, RobotIcon } from "phosphor-react-native";

import Button from "@/components/ui/button";
import EmptyState from "@/components/ui/empty-state";
import Header from "@/components/ui/header";
import ListSection from "@/components/ui/list-section";
import Notice from "@/components/ui/notice";
import { SwitchRow } from "@/components/ui/row";
import Screen from "@/components/ui/screen";
import SecretForm from "@/features/settings/components/secret-form";

import { useProviderScreen } from "../../hooks/use-provider-screen";
import { PROVIDER_COPY, PROVIDERS_COPY } from "../../utils/content";
import ProviderEnv from "../provider-env";
import ProviderIdentity from "../provider-identity";
import ProviderModels from "../provider-models";
import ProviderRuntime from "../provider-runtime";
import ProviderStatus from "../provider-status";

const ProviderView = () => {
  const screen = useProviderScreen();
  const { provider, status, enabled, apiKey, identity, remove } = screen;
  return (
    <Screen
      avoidKeyboard
      header={
        <Header
          title={provider?.name ?? PROVIDER_COPY.title}
          onBack={screen.back}
          actions={provider?.enabled ? [{ id: "refresh", icon: ArrowClockwiseIcon, label: PROVIDERS_COPY.refresh, onPress: screen.refresh, loading: screen.checking }] : undefined}
        />
      }
      testID="provider-screen"
    >
      {provider && status ? (
        <>
          {screen.saveError ? <Notice tone="danger" message={screen.saveError} /> : null}
          <ListSection footnote={PROVIDER_COPY.enabledFootnote}>
            <SwitchRow title={PROVIDER_COPY.enabled} value={enabled.value} onValueChange={enabled.set} disabled={enabled.disabled} testID="provider-enabled" />
          </ListSection>
          <ProviderStatus {...status} onDocs={screen.openDocs} onClaudeAccounts={screen.openClaudeAccounts} />
          {apiKey ? (
            <SecretForm
              label={apiKey.label}
              placeholder={PROVIDER_COPY.keyPlaceholder}
              hint={apiKey.hint}
              value={apiKey.value}
              onChange={apiKey.onChange}
              saveLabel={PROVIDER_COPY.keySave}
              onSave={apiKey.save}
              saving={apiKey.saving}
              removeLabel={PROVIDER_COPY.keyRemove}
              onRemove={apiKey.remove}
              removing={apiKey.removing}
              testID="provider-key"
            />
          ) : null}
          {identity ? <ProviderIdentity {...identity} /> : null}
          <ProviderModels {...screen.models} />
          <ProviderRuntime {...screen.runtime} />
          <ProviderEnv {...screen.env} />
          <Button variant="danger" label={remove.label} onPress={remove.onPress} loading={remove.pending} testID="provider-remove" />
        </>
      ) : screen.loading ? (
        <ListSection loading />
      ) : screen.error ? (
        <EmptyState icon={RobotIcon} title={PROVIDERS_COPY.failed} message={screen.error} actionLabel={PROVIDERS_COPY.retry} onAction={screen.retry} />
      ) : (
        <EmptyState icon={RobotIcon} title={PROVIDER_COPY.missingTitle} message={PROVIDER_COPY.missingMessage} />
      )}
    </Screen>
  );
};

export default ProviderView;
