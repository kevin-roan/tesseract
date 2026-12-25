import type { AgentRunBrainContext } from "@tesseract/protocol";

import { useBrainNavigation } from "../../hooks/use-brain-navigation";
import BrainChips from "../brain-chips";

export type RunBrainContextsProps = { contexts: readonly AgentRunBrainContext[] };

/** The contexts a message carried, as links to them. */
const RunBrainContexts = ({ contexts }: RunBrainContextsProps) => {
  const nav = useBrainNavigation();
  return <BrainChips contexts={contexts} onOpen={nav.open} testID="run-brain-contexts" />;
};

export default RunBrainContexts;
