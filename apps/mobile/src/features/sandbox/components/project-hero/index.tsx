import { View } from "react-native";
import type { Project } from "@tesseract/protocol";

import Badge from "@/components/ui/badge";
import Card from "@/components/ui/card";
import ProjectMark from "@/components/ui/project-mark";
import PropertyList from "@/components/ui/property-list";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import { MaxFontSizeMultiplier } from "@/theme";

import type { ProjectDetailState } from "../../hooks/use-project-detail";
import { PROJECT_COPY } from "../../utils/project-content";
import createStyles from "./styles";

export type ProjectHeroProps = {
  detail: ProjectDetailState;
  project: Project;
};

const ProjectHero = ({ detail, project }: ProjectHeroProps) => {
  const { styles } = useThemeStyles(createStyles);
  return (
    <Card testID="project-hero">
      <View style={styles.titleRow}>
        <ProjectMark size="sm" />
        <Text
          variant="h2"
          numberOfLines={2}
          accessibilityRole="header"
          maxFontSizeMultiplier={MaxFontSizeMultiplier.heading}
          style={styles.title}
        >
          {project.name}
        </Text>
        {detail.runtimeBadge ? <Badge {...detail.runtimeBadge} inline /> : null}
      </View>
      {detail.hostNotice ? (
        <Text variant="bodySmall" color="textSecondary" testID="project-host-notice">
          {detail.hostNotice}
        </Text>
      ) : null}
      <PropertyList items={detail.properties} accessibilityLabel={PROJECT_COPY.chips} testID="project-properties" />
    </Card>
  );
};

export default ProjectHero;
