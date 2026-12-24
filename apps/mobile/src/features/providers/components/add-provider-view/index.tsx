import Button from "@/components/ui/button";
import Header from "@/components/ui/header";
import Notice from "@/components/ui/notice";
import Screen from "@/components/ui/screen";
import TextField from "@/components/ui/text-field";
import ChoiceSection from "@/features/settings/components/choice-section";

import { useAddProvider } from "../../hooks/use-add-provider";
import { PROVIDERS_COPY } from "../../utils/content";

const AddProviderView = () => {
  const form = useAddProvider();
  return (
    <Screen
      header={<Header title={PROVIDERS_COPY.addTitle} subtitle={PROVIDERS_COPY.addSubtitle} onBack={form.back} />}
      footer={<Button label={PROVIDERS_COPY.addCreate} onPress={form.create} loading={form.creating} disabled={!form.canCreate} stretch testID="add-provider-create" />}
      testID="add-provider-screen"
    >
      <ChoiceSection title={PROVIDERS_COPY.addAgent} rows={form.agents} onSelect={form.selectAgent} footnote={PROVIDERS_COPY.addAgentFootnote} rowTestID="add-provider-agent" />
      <TextField
        label={PROVIDERS_COPY.addName}
        value={form.name.value}
        onChangeText={form.name.onChange}
        placeholder={form.name.placeholder}
        maxLength={form.name.maxLength}
        hint={form.name.hint}
        error={form.name.error}
        autoCapitalize="words"
        returnKeyType="done"
        onSubmitEditing={form.create}
        editable={!form.creating}
        testID="add-provider-name"
      />
      {form.error ? <Notice tone="danger" message={form.error} /> : null}
    </Screen>
  );
};

export default AddProviderView;
