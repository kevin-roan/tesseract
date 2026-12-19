import { PlayCircleIcon } from "phosphor-react-native";

import ListSection from "@/components/ui/list-section";
import Row from "@/components/ui/row";

import { RUN_COPY } from "../../utils/run";

export type HostRunEntryProps = {
  onOpen: () => void;
};

const HostRunEntry = ({ onOpen }: HostRunEntryProps) => (
  <ListSection title={RUN_COPY.title} variant="plain" testID="host-run-entry">
    <Row icon={PlayCircleIcon} title={RUN_COPY.entryTitle} subtitle={RUN_COPY.entrySubtitle} chevron onPress={onOpen} />
  </ListSection>
);

export default HostRunEntry;
