import { CheckCircleIcon } from "phosphor-react-native";

import Badge from "@/components/ui/badge";
import { NEEDS_ME_COPY } from "@/features/chat/utils/content";

/** Marks a chat in a list as one the user still wants to check. */
const NeedsMeBadge = () => <Badge label={NEEDS_ME_COPY.label} tone="success" icon={CheckCircleIcon} inline testID="needs-me-badge" />;

export default NeedsMeBadge;
