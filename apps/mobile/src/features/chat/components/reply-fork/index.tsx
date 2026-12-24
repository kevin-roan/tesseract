import { GitForkIcon } from "phosphor-react-native";

import IconButton from "@/components/ui/icon-button";

import { FORK_COPY } from "../../utils/content";

export type ReplyForkProps = {
  onPress: () => void;
  testID?: string;
};

/** Starts a new chat that goes on from this reply. */
const ReplyFork = ({ onPress, testID }: ReplyForkProps) => (
  <IconButton compact icon={GitForkIcon} color="textTertiary" label={FORK_COPY.fromHere} onPress={onPress} testID={testID} />
);

export default ReplyFork;
