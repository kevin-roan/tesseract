import { ClockIcon } from "phosphor-react-native";
import type { AgentRun } from "@tesseract/protocol";

import Notice from "@/components/ui/notice";

import { useLimitWait } from "../../hooks/use-limit-wait";

export type LimitNoticeProps = { run: AgentRun; runs: readonly AgentRun[] | undefined };

/** Below a run that ended on a usage limit; ticks on its own so the feed does not. */
const LimitNotice = ({ run, runs }: LimitNoticeProps) => {
  const wait = useLimitWait(run, runs);
  if (!wait) return null;
  const { error, ...notice } = wait;
  return (
    <>
      <Notice tone="warning" icon={ClockIcon} {...notice} testID="limit-notice" />
      {error ? <Notice tone="danger" message={error} /> : null}
    </>
  );
};

export default LimitNotice;
