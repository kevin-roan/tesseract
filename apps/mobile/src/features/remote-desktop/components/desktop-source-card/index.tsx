import { StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import type { DesktopSource } from "@tesseract/protocol";

import Card from "@/components/ui/card";
import IconButton from "@/components/ui/icon-button";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import { IconSize } from "@/theme";

import { useDesktopFloat } from "../../hooks/use-desktop-float";
import { useDesktopThumbnail } from "../../hooks/use-desktop-thumbnail";
import { DESKTOP_COPY, DESKTOP_ICONS } from "../../utils/content";
import { sourceMeta } from "../../utils/sources";
import createStyles from "./styles";

export type DesktopSourceCardProps = {
  source: DesktopSource;
  thumbnailVersion: number;
  /** Whether floating it asks for control. */
  control: boolean;
  onOpen: (source: DesktopSource) => void;
};

const DesktopSourceCard = ({ source, thumbnailVersion, control, onOpen }: DesktopSourceCardProps) => {
  const { theme, styles } = useThemeStyles(createStyles);
  const thumbnail = useDesktopThumbnail(source.id, source.thumbnail, thumbnailVersion);
  const { floating, float } = useDesktopFloat(source.id);
  const IconComponent = DESKTOP_ICONS[source.kind];
  const meta = sourceMeta(source);

  return (
    <View style={styles.frame}>
      <Card
        padded={false}
        onPress={() => onOpen(source)}
        accessibilityLabel={[source.name, meta].filter(Boolean).join(", ")}
        style={styles.card}
        testID={`desktop-source-${source.id}`}
      >
        <View style={styles.preview}>
          <IconComponent size={IconSize.xl} color={theme.colors.textTertiary} />
          {thumbnail ? (
            <Image
              source={thumbnail}
              style={StyleSheet.absoluteFill}
              contentFit="contain"
              cachePolicy="none"
              accessibilityLabel={DESKTOP_COPY.thumbnail(source.name)}
            />
          ) : null}
        </View>
        <View style={styles.body}>
          <Text variant="label" numberOfLines={1}>
            {source.name}
          </Text>
          {meta ? (
            <Text variant="caption" color="textSecondary" numberOfLines={1}>
              {meta}
            </Text>
          ) : null}
        </View>
      </Card>
      <View style={styles.float}>
        <IconButton
          icon={DESKTOP_ICONS.float}
          label={DESKTOP_COPY.float(source.name)}
          variant="filled"
          color={floating ? "accentStrong" : "text"}
          active={floating}
          compact
          onPress={() => float(source.name, control)}
          testID={`desktop-float-${source.id}`}
        />
      </View>
    </View>
  );
};

export default DesktopSourceCard;
