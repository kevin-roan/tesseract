import Avatar from "@/components/ui/avatar";
import ListSection from "@/components/ui/list-section";
import Notice from "@/components/ui/notice";
import Row from "@/components/ui/row";

import { useMachineIdentity } from "../../hooks/use-machine-identity";
import { MACHINE_TAB_COPY } from "../../utils/content";

const IdentitySection = () => {
  const identity = useMachineIdentity();
  if (!identity) return null;
  const { person, missing } = identity;
  return (
    <ListSection title={MACHINE_TAB_COPY.identity} variant={missing ? "plain" : "card"} testID="machine-identity">
      {missing ? (
        <Notice tone="info" title={MACHINE_TAB_COPY.identityMissingTitle} message={MACHINE_TAB_COPY.identityMissing} />
      ) : (
        <Row
          leading={<Avatar name={person.name} photo={person.photo} size="md" />}
          title={person.name}
          subtitle={person.tagline}
          meta={person.team}
          testID="profile-name"
        />
      )}
    </ListSection>
  );
};

export default IdentitySection;
