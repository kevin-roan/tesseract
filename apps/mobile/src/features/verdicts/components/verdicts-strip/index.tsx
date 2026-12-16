import { StyleSheet, View } from "react-native";

import ListSection from "@/components/ui/list-section";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import type { Theme } from "@/theme";

import { useVerdictsStrip } from "../../hooks/use-verdicts-strip";
import { VERDICT_COPY } from "../../utils/content";
import VerdictCard from "../verdict-card";

const createStyles = ({ spacing, gutter }: Theme) =>
  StyleSheet.create({ strip: { paddingHorizontal: gutter, paddingTop: spacing.sm } });

const VerdictsStrip = () => {
  const { styles } = useThemeStyles(createStyles);
  const strip = useVerdictsStrip();
  if (strip.count === 0) return null;

  return (
    <View style={styles.strip}>
      <ListSection title={VERDICT_COPY.title} count={strip.count} actionLabel={VERDICT_COPY.all} onAction={strip.list} variant="plain" testID="verdicts-strip">
        {strip.verdicts.map((verdict) => (
          <VerdictCard key={verdict.id} verdict={verdict} onPress={strip.open} compact />
        ))}
      </ListSection>
    </View>
  );
};

export default VerdictsStrip;
