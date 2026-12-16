import type { BarcodeScanningResult } from "expo-camera";

import ListSection from "@/components/ui/list-section";
import Notice from "@/components/ui/notice";
import PairingForm from "@/features/sandbox/components/pairing-form";
import QrScanner from "@/features/sandbox/components/qr-scanner";
import type { ScannerPermission } from "@/features/sandbox/hooks/use-qr-scanner";
import type { PairingDraft, PairingErrors, PairingField, PairingStatus } from "@/features/sandbox/types";

import { HOST_PAIRING_FIELDS, HOST_PAIRING_SUBMIT, HOST_PAIRING_VALIDATING, HOST_QR, HOST_SCREEN } from "../../utils/content";

export type HostSetupProps = {
  fromLink: boolean;
  scanner: {
    permission: ScannerPermission;
    requestPermission: () => Promise<unknown>;
    onBarcodeScanned: (result: BarcodeScanningResult) => void;
    rescan: () => void;
  };
  form: {
    draft: PairingDraft;
    errors: PairingErrors;
    message: string | null;
    status: PairingStatus;
    setField: (field: PairingField, value: string) => void;
    submit: () => void;
  };
};

const HostSetup = ({ fromLink, scanner, form }: HostSetupProps) => (
  <>
    {fromLink ? (
      <Notice tone="warning" title={HOST_SCREEN.linkTitle} message={HOST_SCREEN.linkMessage} />
    ) : (
      <QrScanner
        title={HOST_QR.title}
        footer={HOST_QR.footer}
        promptMessage={HOST_QR.promptMessage}
        permission={scanner.permission}
        onRequestPermission={() => void scanner.requestPermission()}
        onScanned={scanner.onBarcodeScanned}
        paused={form.status === "validating"}
        onRescan={form.status === "error" ? scanner.rescan : undefined}
      />
    )}
    <ListSection title={fromLink ? HOST_SCREEN.linkFormTitle : HOST_SCREEN.manualTitle} variant="plain">
      <PairingForm
        draft={form.draft}
        errors={form.errors}
        message={form.message}
        status={form.status}
        onChange={form.setField}
        onSubmit={form.submit}
        fields={HOST_PAIRING_FIELDS}
        submitLabel={HOST_PAIRING_SUBMIT}
        validatingMessage={HOST_PAIRING_VALIDATING}
      />
    </ListSection>
  </>
);

export default HostSetup;
