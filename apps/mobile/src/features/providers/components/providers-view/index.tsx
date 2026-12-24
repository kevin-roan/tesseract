import { ArrowClockwiseIcon, PlusIcon, RobotIcon } from "phosphor-react-native";

import EmptyState from "@/components/ui/empty-state";
import Header from "@/components/ui/header";
import ListSection from "@/components/ui/list-section";
import Menu from "@/components/ui/menu";
import Notice from "@/components/ui/notice";
import Row from "@/components/ui/row";
import Screen from "@/components/ui/screen";

import { useProvidersScreen } from "../../hooks/use-providers-screen";
import { PROVIDERS_COPY } from "../../utils/content";
import ProviderRow from "../provider-row";

const ProvidersView = () => {
  const screen = useProvidersScreen();
  const { defaults } = screen;
  return (
    <Screen
      header={
        <Header
          title={PROVIDERS_COPY.title}
          subtitle={PROVIDERS_COPY.subtitle}
          onBack={screen.back}
          actions={
            screen.ready
              ? [
                  { id: "refresh", icon: ArrowClockwiseIcon, label: PROVIDERS_COPY.refresh, onPress: screen.refresh, loading: screen.refreshing },
                  { id: "add", icon: PlusIcon, label: PROVIDERS_COPY.add, onPress: screen.add },
                ]
              : undefined
          }
        />
      }
      testID="providers-screen"
    >
      {screen.saveError ? <Notice tone="danger" message={screen.saveError} /> : null}
      {screen.unsupported ? (
        <EmptyState icon={RobotIcon} title={PROVIDERS_COPY.unsupportedTitle} message={PROVIDERS_COPY.unsupportedMessage} />
      ) : screen.ready || screen.loading ? (
        <>
          <ListSection title={PROVIDERS_COPY.defaultTitle} footnote={PROVIDERS_COPY.defaultFootnote} loading={screen.loading}>
            {defaults.rows.map((row) => (
              <Row
                key={row.id}
                title={row.label}
                value={row.value}
                chevron
                disabled={defaults.pending || row.options.length === 0}
                onPress={() => defaults.open(row.id)}
                testID={`default-${row.id}`}
              />
            ))}
          </ListSection>
          <ListSection title={PROVIDERS_COPY.listTitle} footnote={PROVIDERS_COPY.listFootnote} loading={screen.loading}>
            {screen.items.map((item) => (
              <ProviderRow key={item.id} item={item} disabled={screen.updating} onPress={screen.open} onToggle={screen.setEnabled} />
            ))}
          </ListSection>
        </>
      ) : (
        <EmptyState icon={RobotIcon} title={PROVIDERS_COPY.failed} message={screen.error} actionLabel={PROVIDERS_COPY.retry} onAction={screen.retry} />
      )}
      <Menu {...defaults.menu} testID="default-menu" />
    </Screen>
  );
};

export default ProvidersView;
