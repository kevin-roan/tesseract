# Inbox page

The desktop version of the mobile app's Inbox (`apps/mobile/src/features/inbox`): everything that happened on the
active machine that you should see. Page id `inbox`, second in the sidebar; no deep link params.

## Ways in

- The bell in the sidebar header, left of search. Its badge is `unreadCount`, in the warning tone while
  `attentionCount > 0`; the label says what is waiting ("Inbox: 2 items waiting on you").
- The Inbox row in the sidebar, the command palette, `Prefix Shift+I` (`goInbox`), and "Open Inbox" on the Overview notice.
- A desktop notification whose item has no verdict, file, run or terminal.

## Content

- `GET /v1/inbox?limit=100`, refreshed on `inbox.updated` and `hello`, so items read on the phone turn read here too.
- Sections, newest first: **Needs you** (unread `needs_input` / `permission`), **Unread**, **Earlier** (read).
- Row: framework logo with a mark for the kind, title (the chat's title for chat items), time, unread dot, project,
  kind and a two-line preview. Titles, projects and previews are blank in incognito.
- Project filter, shown when the inbox has items of two or more projects.
- States: loading, no machine connected, failed (retry), empty.

## Actions

- Opening a row marks it read and goes to its verdict, file (starts the download), run, terminal or chat, else its
  project. A chat started outside Tesseract opens as a read-only transcript.
- "Mark as read" on hover or keyboard focus; "Mark all read" and "Refresh" in the page header.
