import { TerminalIcon } from "phosphor-react-native";
import type { TerminalInfo } from "@tesseract/protocol";

import Badge from "@/components/ui/badge";
import Button from "@/components/ui/button";
import EmptyState from "@/components/ui/empty-state";
import ListSection from "@/components/ui/list-section";
import Notice from "@/components/ui/notice";
import TerminalRow from "@/features/terminals/components/terminal-row";

import { HOST_ACTIONS, HOST_SCREEN } from "../../utils/content";

export type HostShellsProps = {
  list: TerminalInfo[];
  loading: boolean;
  error: string | null;
  creating: boolean;
  closingId: string | null | undefined;
  sessionChip: string;
  onOpen: (id: string) => void;
  onCreate: () => void;
  onClose: (id: string) => void;
  onRetry: () => void;
};

const HostShells = ({ list, loading, error, creating, closingId, sessionChip, onOpen, onCreate, onClose, onRetry }: HostShellsProps) => (
  <>
    {error ? <Notice tone="danger" message={error} actionLabel={HOST_SCREEN.retry} onAction={onRetry} /> : null}
    <Badge label={sessionChip} tone="success" />
    <Button label={HOST_SCREEN.newShell} icon={HOST_ACTIONS.newShell.icon} onPress={onCreate} loading={creating} stretch />
    <ListSection
      title={HOST_SCREEN.sessionsTitle}
      loading={loading}
      empty={<EmptyState compact icon={TerminalIcon} title={HOST_SCREEN.emptyTitle} message={HOST_SCREEN.emptyMessage} />}
    >
      {list.map((terminal) => (
        <TerminalRow
          key={terminal.id}
          terminal={terminal}
          projectName={null}
          onOpen={() => onOpen(terminal.id)}
          onClose={terminal.state === "running" ? () => onClose(terminal.id) : undefined}
          closing={closingId === terminal.id}
        />
      ))}
    </ListSection>
  </>
);

export default HostShells;
