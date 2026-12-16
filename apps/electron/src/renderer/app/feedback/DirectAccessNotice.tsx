import { Banner } from "../../components/Banner";
import { FEEDBACK_LABELS } from "./labels";
import { useDirectNotice } from "./use-direct-notice";

export function DirectAccessNotice() {
  const notice = useDirectNotice();
  return (
    <Banner
      revealed={notice.visible}
      tone="warning"
      title={FEEDBACK_LABELS.directNotice}
      buttonLabel={FEEDBACK_LABELS.switchBack}
      onButton={notice.switchBack}
      dismissLabel={FEEDBACK_LABELS.dismiss}
      onDismiss={notice.dismiss}
    />
  );
}
