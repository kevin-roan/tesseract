import { PlugsIcon } from "phosphor-react-native";

import EmptyState from "@/components/ui/empty-state";
import Header from "@/components/ui/header";
import Notice from "@/components/ui/notice";
import PillTabs from "@/components/ui/pill-tabs";
import Screen from "@/components/ui/screen";

import { useHostScreen } from "../../hooks/use-host-screen";
import { HOST_SCREEN } from "../../utils/content";
import HostAndroid from "../host-android";
import HostIos from "../host-ios";
import HostRunEntry from "../host-run-entry";
import HostSetup from "../host-setup";
import HostShells from "../host-shells";

const HostView = () => {
  const screen = useHostScreen();
  const { shells, devices } = screen;

  return (
    <Screen
      avoidKeyboard
      scroll
      header={<Header title={HOST_SCREEN.title} subtitle={screen.subtitle} onBack={screen.nav.back} actions={screen.headerActions} />}
      testID="host-screen"
    >
      {screen.mode === "loading" ? <EmptyState loading title={HOST_SCREEN.title} /> : null}
      {screen.mode === "setup" ? <HostSetup fromLink={screen.fromLink} scanner={screen.scanner} form={screen.pairing} /> : null}
      {screen.mode === "paired" && screen.issue ? (
        <Notice
          tone="danger"
          icon={PlugsIcon}
          title={screen.issue === "outdated" ? HOST_SCREEN.outdatedTitle : HOST_SCREEN.repairTitle}
          message={shells.error ?? ""}
          actionLabel={screen.issue === "outdated" ? HOST_SCREEN.retry : HOST_SCREEN.repair}
          onAction={screen.issue === "outdated" ? shells.refresh : screen.repair}
        />
      ) : null}
      {screen.mode === "paired" && !screen.issue ? (
        <>
          <HostShells
            list={shells.list}
            loading={shells.loading}
            error={shells.error}
            creating={shells.creating}
            closingId={shells.closingId}
            onOpen={shells.open}
            onCreate={shells.create}
            onClose={shells.close}
            onRetry={shells.refresh}
          />
          <HostRunEntry onOpen={screen.nav.run} />
          {devices.offered ? <PillTabs options={devices.options} value={devices.kind} onChange={devices.select} testID="host-devices" /> : null}
          {devices.kind === "android" ? <HostAndroid android={screen.android} /> : <HostIos ios={screen.ios} />}
        </>
      ) : null}
    </Screen>
  );
};

export default HostView;
