import { GavelIcon, PlusIcon } from "phosphor-react-native";

import Button from "@/components/ui/button";
import EmptyState from "@/components/ui/empty-state";
import Header from "@/components/ui/header";
import Notice from "@/components/ui/notice";
import PillTabs from "@/components/ui/pill-tabs";
import Screen from "@/components/ui/screen";
import { SkeletonRows } from "@/components/ui/skeleton";
import VerdictCard from "@/features/verdicts/components/verdict-card";
import { useVerdictsScreen } from "@/features/verdicts/hooks/use-verdicts-screen";
import { VERDICT_COPY } from "@/features/verdicts/utils/content";

export default function VerdictsScreen() {
  const screen = useVerdictsScreen();

  return (
    <Screen
      refreshing={screen.refreshing}
      onRefresh={screen.refresh}
      testID="verdicts-screen"
      header={<Header title={VERDICT_COPY.title} subtitle={VERDICT_COPY.subtitle} onBack={screen.back} actions={screen.headerActions} />}
      footer={
        screen.hasVerdicts ? <Button label={VERDICT_COPY.create} icon={PlusIcon} stretch onPress={screen.create} testID="verdicts-create" /> : undefined
      }
    >
      {screen.error ? (
        <Notice tone="danger" title={VERDICT_COPY.failed} message={screen.error} actionLabel={VERDICT_COPY.retry} onAction={screen.retry} />
      ) : screen.loading ? (
        <SkeletonRows count={3} />
      ) : screen.empty ? (
        <EmptyState icon={GavelIcon} title={VERDICT_COPY.emptyTitle} message={VERDICT_COPY.emptyMessage} actionLabel={VERDICT_COPY.create} onAction={screen.create} />
      ) : (
        <>
          <PillTabs options={screen.filters} value={screen.filter} onChange={screen.setFilter} testID="verdicts-filter" />
          {screen.items.map((verdict) => (
            <VerdictCard key={verdict.id} verdict={verdict} onPress={screen.open} />
          ))}
        </>
      )}
    </Screen>
  );
}
