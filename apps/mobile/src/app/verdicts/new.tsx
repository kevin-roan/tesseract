import { useLocalSearchParams } from "expo-router";
import { XIcon } from "phosphor-react-native";

import Button from "@/components/ui/button";
import Header from "@/components/ui/header";
import Screen from "@/components/ui/screen";
import { firstParam } from "@/features/sandbox/utils/routes";
import VerdictForm from "@/features/verdicts/components/verdict-form";
import { useVerdictForm } from "@/features/verdicts/hooks/use-verdict-form";
import { VERDICT_FORM_COPY } from "@/features/verdicts/utils/content";
import { runIdsParam } from "@/features/verdicts/utils/routes";

export default function NewVerdictScreen() {
  const params = useLocalSearchParams<{ runs?: string }>();
  const form = useVerdictForm(runIdsParam(firstParam(params.runs)));

  return (
    <Screen
      modal
      dense
      testID="new-verdict-screen"
      header={
        <Header
          title={VERDICT_FORM_COPY.title}
          subtitle={form.sharedPlace ?? undefined}
          actions={[{ id: "close", icon: XIcon, label: VERDICT_FORM_COPY.close, onPress: form.close }]}
        />
      }
      footer={
        <Button
          label={VERDICT_FORM_COPY.submit}
          stretch
          disabled={!form.complete}
          loading={form.saving}
          onPress={() => void form.submit()}
          testID="verdict-form-submit"
        />
      }
    >
      <VerdictForm form={form} />
    </Screen>
  );
}
