import { GitForkIcon } from "phosphor-react-native";

import Notice from "@/components/ui/notice";

import { FORK_COPY } from "../../utils/content";

export type ForkNoticeProps = { onCancel: () => void };

/** Above the composer while the next message starts a fork. */
const ForkNotice = ({ onCancel }: ForkNoticeProps) => (
  <Notice
    tone="info"
    icon={GitForkIcon}
    title={FORK_COPY.title}
    message={FORK_COPY.message}
    actionLabel={FORK_COPY.cancel}
    onAction={onCancel}
    testID="fork-notice"
  />
);

export default ForkNotice;
