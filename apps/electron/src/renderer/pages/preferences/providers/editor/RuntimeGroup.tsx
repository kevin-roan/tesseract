import { SettingsGroup } from "../../../../components/PreferenceRows";
import { RUNTIME_LABELS as L } from "../labels";
import { runtimeChanges, savedRuntime } from "../model";
import { RuntimeFields } from "../RuntimeFields";
import { SaveActions } from "./SaveActions";
import type { ProviderGroupProps } from "./types";

export function RuntimeGroup({ provider, editor }: ProviderGroupProps) {
  const { binaryPath, homePath, launchArgs } = editor.draft;
  const saved = savedRuntime(provider);
  const values = { binaryPath: binaryPath ?? saved.binaryPath, homePath: homePath ?? saved.homePath, launchArgs: launchArgs ?? saved.launchArgs };
  const changes = runtimeChanges(provider, values);
  const save = () => {
    if (changes && !editor.saving) void editor.save({ config: changes }, "binaryPath", "homePath", "launchArgs");
  };
  return (
    <SettingsGroup
      title={L.title}
      description={L.description}
      actions={<SaveActions dirty={changes !== null} saving={editor.saving} onSave={save} onRevert={() => editor.revert("binaryPath", "homePath", "launchArgs")} />}
    >
      <RuntimeFields agent={provider.agent} values={values} resolvedPath={provider.resolvedPath} onChange={editor.edit} onSubmit={save} />
    </SettingsGroup>
  );
}
