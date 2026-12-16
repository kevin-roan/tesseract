import type { ReactNode } from "react";
import type { AndroidLinkInfo } from "@tesseract/protocol";

import type { HostDeviceKind } from "../../types";
import { localLinkBadge } from "../../utils/android";
import { ANDROID_ICONS, LOCAL_LINK_COPY } from "../../utils/content";
import DeviceCard from "../device-card";

export type LocalLinkCardProps = {
  kind: HostDeviceKind;
  link: AndroidLinkInfo;
  children?: ReactNode;
};

/** The link the host daemon keeps to the direct-access controller on the same computer: automatic, nothing to link. */
const LocalLinkCard = ({ kind, link, children = null }: LocalLinkCardProps) => (
  <DeviceCard
    icon={ANDROID_ICONS.link}
    title={LOCAL_LINK_COPY.title}
    subtitle={LOCAL_LINK_COPY.subtitle}
    badge={localLinkBadge(link)}
    error={link.lastError}
    note={link.lastError ? null : LOCAL_LINK_COPY.messages[kind]}
  >
    {children}
  </DeviceCard>
);

export default LocalLinkCard;
