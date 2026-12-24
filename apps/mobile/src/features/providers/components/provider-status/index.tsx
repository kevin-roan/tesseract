import { BookOpenIcon, SparkleIcon } from "phosphor-react-native";

import CodeBlock from "@/components/ui/code-block";
import ListSection from "@/components/ui/list-section";
import Notice from "@/components/ui/notice";
import Row from "@/components/ui/row";
import DetailSection from "@/features/settings/components/detail-section";
import type { DetailItem } from "@/features/settings/types";

import { PROVIDER_COPY } from "../../utils/content";
import type { SetupCommand } from "../../utils/status";

export type ProviderStatusProps = {
  items: readonly DetailItem[];
  message: string | null;
  commands: readonly SetupCommand[];
  onDocs: () => void;
  onClaudeAccounts: (() => void) | null;
};

const ProviderStatus = ({ items, message, commands, onDocs, onClaudeAccounts }: ProviderStatusProps) => (
  <>
    <DetailSection title={PROVIDER_COPY.statusTitle} items={items} testID="provider-status" />
    {message ? <Notice tone="warning" message={message} /> : null}
    {commands.map(({ id, label, command }) => (
      <ListSection key={id} title={label} footnote={PROVIDER_COPY.setupFootnote} variant="plain">
        <CodeBlock code={command} wrap testID={`provider-command-${id}`} />
      </ListSection>
    ))}
    <ListSection>
      {onClaudeAccounts ? (
        <Row icon={SparkleIcon} title={PROVIDER_COPY.claudeAccounts} subtitle={PROVIDER_COPY.claudeAccountsDetail} chevron onPress={onClaudeAccounts} testID="provider-claude-accounts" />
      ) : null}
      <Row icon={BookOpenIcon} title={PROVIDER_COPY.docs} chevron onPress={onDocs} testID="provider-docs" />
    </ListSection>
  </>
);

export default ProviderStatus;
