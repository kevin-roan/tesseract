import Header from "@/components/ui/header";
import ListSection from "@/components/ui/list-section";
import Notice from "@/components/ui/notice";
import Screen from "@/components/ui/screen";

import { usePairScreen } from "../../hooks/use-pair-screen";
import { PAIR_SCREEN } from "../../utils/pair-content";
import PairingForm from "../pairing-form";
import QrScanner from "../qr-scanner";

const PairView = () => {
  const { nav, form, scanner, pair, fromLink, manualOnly, canRescan } = usePairScreen();

  return (
    <Screen avoidKeyboard header={<Header title={PAIR_SCREEN.title} subtitle={PAIR_SCREEN.subtitle} onBack={nav.back} />} testID="pair-screen">
      {fromLink ? (
        <Notice tone="warning" title={PAIR_SCREEN.linkTitle} message={PAIR_SCREEN.linkMessage} />
      ) : (
        <Notice tone="warning" title={PAIR_SCREEN.noticeTitle} message={PAIR_SCREEN.notice} />
      )}
      {fromLink || manualOnly ? null : (
        <QrScanner
          permission={scanner.permission}
          onRequestPermission={() => void scanner.requestPermission()}
          onScanned={scanner.onBarcodeScanned}
          paused={form.status === "validating"}
          onRescan={canRescan ? scanner.rescan : undefined}
        />
      )}
      <ListSection title={fromLink ? PAIR_SCREEN.linkFormTitle : manualOnly ? undefined : PAIR_SCREEN.manualTitle} variant="plain">
        <PairingForm draft={form.draft} errors={form.errors} message={form.message} status={form.status} onChange={form.setField} onSubmit={pair} />
      </ListSection>
    </Screen>
  );
};

export default PairView;
