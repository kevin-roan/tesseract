import { useLocalSearchParams } from "expo-router";
import { GavelIcon } from "phosphor-react-native";

import EmptyState from "@/components/ui/empty-state";
import Header from "@/components/ui/header";
import Screen from "@/components/ui/screen";
import { firstParam } from "@/features/sandbox/utils/routes";
import VerdictDetail from "@/features/verdicts/components/verdict-detail";
import { useVerdictScreen } from "@/features/verdicts/hooks/use-verdict-screen";
import { VERDICT_COPY } from "@/features/verdicts/utils/content";

export default function VerdictScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const screen = useVerdictScreen(firstParam(params.id) ?? "");
  const header = (
    <Header
      title={screen.verdict?.name ?? VERDICT_COPY.title}
      subtitle={screen.progress?.label}
      tone={screen.progress?.tone}
      live={screen.active}
      onBack={screen.back}
      actions={screen.headerActions}
    />
  );

  if (!screen.verdict) {
    return (
      <Screen header={header}>
        {screen.missing ? (
          <EmptyState icon={GavelIcon} title={VERDICT_COPY.missingTitle} message={VERDICT_COPY.missingMessage} />
        ) : screen.error ? (
          <EmptyState icon={GavelIcon} title={VERDICT_COPY.failed} message={screen.error} actionLabel={VERDICT_COPY.retry} onAction={screen.retry} />
        ) : (
          <EmptyState loading title={VERDICT_COPY.loading} />
        )}
      </Screen>
    );
  }

  return (
    <Screen refreshing={screen.refreshing} onRefresh={screen.refresh} header={header} testID="verdict-screen">
      <VerdictDetail screen={screen} />
    </Screen>
  );
}
