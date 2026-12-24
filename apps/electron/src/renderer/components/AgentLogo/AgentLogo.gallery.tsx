import { AGENT_KINDS } from "@tesseract/protocol";
import { defineGalleryEntry } from "../../app/define";
import { ProviderMark } from "../ProviderMark";
import { AgentLogo } from "./AgentLogo";
import { GALLERY_ACCENT, GALLERY_SIZES, GALLERY_STYLE } from "./gallery-samples";

export default defineGalleryEntry({
  id: "agent-logo",
  title: "AgentLogo",
  group: "Agents",
  render: () => (
    <div style={GALLERY_STYLE}>
      {GALLERY_SIZES.flatMap((size) => AGENT_KINDS.map((agent) => <AgentLogo key={`${agent}-${size}`} agent={agent} size={size} />))}
      {AGENT_KINDS.map((agent) => (
        <ProviderMark key={agent} provider={{ agent, accentColor: GALLERY_ACCENT }} />
      ))}
    </div>
  ),
});
