import { BrainIcon } from "phosphor-react-native";

import IconButton from "@/components/ui/icon-button";

import type { ComposerBrainState } from "../../hooks/use-composer-brain";
import { BRAIN_PICKER_COPY } from "../../utils/content";

export type BrainButtonProps = { brain: ComposerBrainState; disabled?: boolean; onPress: () => void };

/** Opens the brain from a composer; the dot says that the chat already uses contexts. */
const BrainButton = ({ brain, disabled, onPress }: BrainButtonProps) => (
  <IconButton
    icon={BrainIcon}
    label={brain.used.length > 0 ? BRAIN_PICKER_COPY.buttonUsed(brain.used.length) : BRAIN_PICKER_COPY.button}
    active={brain.picked.length > 0}
    badge={brain.used.length > 0}
    disabled={disabled}
    onPress={onPress}
    testID="composer-brain"
  />
);

export default BrainButton;
