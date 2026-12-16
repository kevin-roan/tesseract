import type { ReactNode } from "react";
import { View } from "react-native";
import type { Icon } from "phosphor-react-native";

import Badge from "@/components/ui/badge";
import Card from "@/components/ui/card";
import Row from "@/components/ui/row";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import type { Tone } from "@/lib/tone";

import createStyles from "./styles";

export type DeviceCardProps = {
  icon: Icon;
  title: string;
  subtitle?: string;
  meta?: string;
  badge?: { label: string; tone?: Tone };
  monoSubtitle?: boolean;
  error?: string | null;
  note?: string | null;
  /** Buttons under the text. */
  children: ReactNode;
};

const DeviceCard = ({ icon, title, subtitle, meta, badge, monoSubtitle, error, note, children }: DeviceCardProps) => {
  const { styles } = useThemeStyles(createStyles);
  return (
    <Card padded={false}>
      <Row icon={icon} title={title} subtitle={subtitle} monoSubtitle={monoSubtitle} trailing={badge ? <Badge {...badge} /> : undefined} />
      <View style={styles.body}>
        {meta ? (
          <Text variant="caption" color="textTertiary">
            {meta}
          </Text>
        ) : null}
        {error ? (
          <Text variant="caption" color="danger" selectable>
            {error}
          </Text>
        ) : null}
        {note ? (
          <Text variant="caption" color="textTertiary" selectable>
            {note}
          </Text>
        ) : null}
        <View style={styles.actions}>{children}</View>
      </View>
    </Card>
  );
};

export default DeviceCard;
