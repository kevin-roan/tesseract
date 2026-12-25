import { BrainIcon } from "phosphor-react-native";

import EmptyState from "@/components/ui/empty-state";
import Header from "@/components/ui/header";
import Notice from "@/components/ui/notice";
import Screen from "@/components/ui/screen";
import { SkeletonRows } from "@/components/ui/skeleton";

import { useBrainScreen } from "../../hooks/use-brain-screen";
import { BRAIN_COPY } from "../../utils/content";
import BrainList from "../brain-list";

const BrainView = () => {
  const screen = useBrainScreen();
  const header = <Header title={BRAIN_COPY.title} subtitle={BRAIN_COPY.subtitle} onBack={screen.nav.back} actions={screen.headerActions} />;

  if (screen.hasContexts) {
    return (
      <Screen scroll={false} avoidKeyboard header={header} testID="brain-screen">
        <BrainList
          sections={screen.sections}
          now={screen.now}
          query={screen.query}
          onQueryChange={screen.setQuery}
          onOpen={screen.nav.open}
          refreshing={screen.refreshing}
          onRefresh={screen.refresh}
        />
      </Screen>
    );
  }

  return (
    <Screen header={header} refreshing={screen.refreshing} onRefresh={screen.refresh} testID="brain-screen">
      {screen.loading ? (
        <SkeletonRows count={4} />
      ) : screen.unsupported ? (
        <EmptyState icon={BrainIcon} title={BRAIN_COPY.unsupportedTitle} message={BRAIN_COPY.unsupportedMessage} actionLabel={BRAIN_COPY.retry} onAction={screen.retry} />
      ) : screen.error ? (
        <Notice tone="danger" title={BRAIN_COPY.failed} message={screen.error} actionLabel={BRAIN_COPY.retry} onAction={screen.retry} />
      ) : (
        <EmptyState icon={BrainIcon} title={BRAIN_COPY.emptyTitle} message={BRAIN_COPY.emptyMessage} actionLabel={BRAIN_COPY.create} onAction={screen.nav.create} />
      )}
    </Screen>
  );
};

export default BrainView;
