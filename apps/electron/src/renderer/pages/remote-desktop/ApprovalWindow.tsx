import { useRemoteDesktop } from "../../features/remote-desktop/hooks/use-remote-desktop";
import { ApprovalPrompt } from "./ApprovalPrompt";

export default function ApprovalWindow() {
  const { state, answer } = useRemoteDesktop();
  const approvals = state?.approvals ?? [];
  const [approval] = approvals;
  if (!approval) return null;
  return <ApprovalPrompt key={approval.id} approval={approval} waiting={approvals.length - 1} onAnswer={(value) => answer(approval.id, value)} />;
}
