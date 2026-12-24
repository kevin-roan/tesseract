import { useNow } from "../../../onboarding/shared/use-now";
import { NOW_TICK_MS } from "../shared/constants";
import { PreferencesPage } from "../shared/PreferencesPage";
import { AddProviderDialog } from "./add/AddProviderDialog";
import { DefaultGroup } from "./DefaultGroup";
import { ProviderDetails } from "./editor/ProviderDetails";
import { ProviderList } from "./ProviderList";
import { ProvidersHeader } from "./ProvidersHeader";
import { ProvidersNotice } from "./ProvidersNotice";
import { useProvidersPage } from "./use-providers-page";
import { useRevealDetails } from "./use-reveal-details";
import styles from "./ProvidersPreferences.module.css";

export default function ProvidersPreferences() {
  const now = useNow(true, NOW_TICK_MS);
  const page = useProvidersPage();
  const { settings, provider, editor, actions } = page;
  const { listRef, detailsRef, reveal } = useRevealDetails();
  return (
    <PreferencesPage wide>
      <ProvidersHeader
        providers={settings?.providers ?? []}
        now={now}
        ready={settings !== undefined}
        refreshing={actions.refreshing}
        onRefresh={() => void actions.refresh()}
        onAdd={() => page.setAdding(true)}
      />
      <ProvidersNotice loading={page.loading} online={page.online} offline={page.offline} unsupported={page.unsupported} error={page.error} hasSettings={settings !== undefined} onRetry={page.retry} />
      {settings ? <DefaultGroup settings={settings} onChange={(selection) => void actions.setDefault(selection)} /> : null}
      {settings && provider && editor ? (
        <div className={styles.container}>
          <div className={styles.panel}>
            <ProviderList
              ref={listRef}
              providers={settings.providers}
              selectedId={provider.id}
              onSelect={(id) => {
                page.select(id);
                reveal();
              }}
              onEnable={(id, enabled) => void actions.update(id, { enabled })}
            />
            <ProviderDetails key={provider.id} ref={detailsRef} provider={provider} editor={editor} />
          </div>
        </div>
      ) : null}
      {settings ? (
        <AddProviderDialog open={page.adding} providers={settings.providers} onCreate={page.create} onClose={() => page.setAdding(false)} />
      ) : null}
    </PreferencesPage>
  );
}
