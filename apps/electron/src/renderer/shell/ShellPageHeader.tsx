import { useLocation } from "react-router";
import { isPageId } from "../../shared/routes";
import { pageKeyOf } from "../app/feedback";
import { useNavigateTo } from "../app/navigation";
import { findPage } from "../app/registry/pages";
import { useShortcutKeys } from "../app/shortcuts/use-keymap";
import { IconButton } from "../components/IconButton";
import { IncognitoButton } from "../components/IncognitoButton";
import { PageHeader } from "../components/PageHeader";
import { useHeaderStore } from "./header-store";
import { SHELL_LABELS } from "./labels";

export interface ShellPageHeaderProps {
  onBack?: () => void;
  onShowSidebar?: () => void;
  backdrop?: boolean;
  trafficLightInset?: boolean;
}

export function ShellPageHeader({ onBack, onShowSidebar, backdrop, trafficLightInset }: ShellPageHeaderProps) {
  const pageId = pageKeyOf(useLocation().pathname);
  const page = findPage(pageId);
  const header = useHeaderStore();
  const shortcut = useShortcutKeys();
  const navigateTo = useNavigateTo();
  return (
    <PageHeader
      title={header.title ?? page?.title ?? ""}
      parent={header.parent}
      redactTitle={header.redactTitle}
      onParentClick={header.parent && isPageId(pageId) ? () => navigateTo(pageId) : undefined}
      actions={
        <>
          {header.actions}
          <IncognitoButton />
        </>
      }
      leading={onShowSidebar ? <IconButton icon="sidebar" label={SHELL_LABELS.showSidebar} shortcut={shortcut("toggleSidebar")} onClick={onShowSidebar} /> : undefined}
      onBack={onBack ?? header.onBack ?? undefined}
      backLabel={SHELL_LABELS.back}
      backdrop={backdrop}
      trafficLightInset={trafficLightInset}
    />
  );
}
