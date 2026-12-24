import type { SessionTarget } from "@/features/chats/utils/sessions";

const SCHEME = "tesseract://";

const link = (path: string, id?: string) => `${SCHEME}${path}${id === undefined ? "" : `/${encodeURIComponent(id)}`}`;

export const runLink = (id: string) => link("island/run", id);
export const buildLink = (id: string) => link("sandbox/builds", id);
export const machineLink = () => link("machine");

export function chatLink(target: SessionTarget): string {
  switch (target.kind) {
    case "agentRun":
      return runLink(target.id);
    case "terminal":
      return link("sandbox/terminal", target.id);
    case "resume":
      return link("chats", target.id);
  }
}
