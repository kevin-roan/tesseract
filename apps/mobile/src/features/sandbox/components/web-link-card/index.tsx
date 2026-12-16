import { useMemo } from "react";
import { View } from "react-native";
import { ArrowSquareOutIcon, GlobeIcon } from "phosphor-react-native";
import type { ListeningPort } from "@tesseract/protocol";

import Button from "@/components/ui/button";
import Text from "@/components/ui/text";
import ResourceItem from "@/features/sandbox/components/resource-item";
import { useAppTheme } from "@/hooks/use-app-theme";

import { siteLabel, siteUrl } from "../../utils/sites";
import createStyles from "./styles";

export type WebLinkCardProps = {
  site: ListeningPort;
  onOpen?: (url: string) => void;
  onPress?: () => void;
};

const WebLinkCard = ({ site, onOpen, onPress }: WebLinkCardProps) => {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const url = siteUrl(site);
  const label = siteLabel(site);

  return (
    <ResourceItem
      icon={GlobeIcon}
      title={label}
      subtitle={site.command}
      monospaceSubtitle
      onPress={onPress}
      footer={
        url && onOpen ? (
          <Button
            label="Open in browser"
            icon={ArrowSquareOutIcon}
            variant="secondary"
            size="sm"
            onPress={() => onOpen(url)}
            accessibilityLabel={`Open ${label} in browser`}
          />
        ) : undefined
      }
    >
      {url ? (
        <View style={styles.well}>
          <Text variant="code" selectable>
            {url}
          </Text>
        </View>
      ) : (
        <Text variant="caption" color="textTertiary">
          {"No Tailscale IP yet, so this site can't be reached from your phone."}
        </Text>
      )}
    </ResourceItem>
  );
};

export default WebLinkCard;
