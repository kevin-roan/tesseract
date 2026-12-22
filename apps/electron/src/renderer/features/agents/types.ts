export interface ConversationPaneProps {
  runId: string;
  compact: boolean;
  autoFocus?: boolean;
  onClose(): void;
}
