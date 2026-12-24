import { useLocation } from "react-router";
import { useInboxCounts } from "../../../app/connection";
import { pageKeyOf } from "../../../app/feedback";
import { useNavigateTo } from "../../../app/navigation";
import { useShortcutKeys } from "../../../app/shortcuts/use-keymap";
import { IconButton } from "../../../components/IconButton";
import { INBOX_ICON, INBOX_PAGE } from "../constants";
import { inboxButtonLabel } from "../labels";
import { inboxDotTone } from "../model";

/** Opens the inbox; a dot marks unread items, in the attention colour while Claude waits on the user. */
export function InboxButton() {
  const navigateTo = useNavigateTo();
  const shortcut = useShortcutKeys();
  const counts = useInboxCounts();
  const current = pageKeyOf(useLocation().pathname) === INBOX_PAGE;
  return (
    <IconButton
      icon={INBOX_ICON}
      label={inboxButtonLabel(counts)}
      shortcut={shortcut("goInbox")}
      checked={current}
      dot={inboxDotTone(counts)}
      onClick={() => navigateTo(INBOX_PAGE)}
    />
  );
}
