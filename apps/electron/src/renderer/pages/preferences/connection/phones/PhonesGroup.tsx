import { ActionButton } from "../../../../components/ActionButton";
import { PreferenceRow, SettingsGroup } from "../../../../components/PreferenceRows";
import { formatWhen } from "../../account/model";
import { PHONES_LABELS as L } from "./labels";
import { phoneSubtitle } from "./model";
import { usePhones } from "./use-phones";

export function PhonesGroup() {
  const view = usePhones();
  if (!view.visible) return null;
  return (
    <SettingsGroup title={L.title} description={L.description}>
      {view.error ? <PreferenceRow title={view.error} /> : null}
      {!view.error && !view.loading && view.phones.length === 0 ? <PreferenceRow title={L.empty} /> : null}
      {view.phones.map((phone) => (
        <PreferenceRow
          key={phone.id}
          title={phone.name}
          subtitle={phoneSubtitle(phone, (iso) => formatWhen(iso))}
          suffix={<ActionButton size="sm" variant="destructive" label={L.forget} disabled={view.busy} onClick={() => view.forget(phone)} />}
        />
      ))}
    </SettingsGroup>
  );
}
