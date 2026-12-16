import { View } from "react-native";
import { ChatsCircleIcon, DotsThreeIcon, GitBranchIcon, LockSimpleIcon } from "phosphor-react-native";

import Card from "@/components/ui/card";
import Chip from "@/components/ui/chip";
import IconButton from "@/components/ui/icon-button";
import Pressable from "@/components/ui/pressable";
import ProjectMark from "@/components/ui/project-mark";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import { PROJECTS_TAB_COPY, type ProjectListItem } from "../../utils/projects-tab";
import createStyles from "./styles";

export type ProjectCardProps = {
  project: ProjectListItem;
  onPress: () => void;
  onChat: () => void;
  onMore: () => void;
};

const ProjectCard = ({ project, onPress, onChat, onMore }: ProjectCardProps) => {
  const { styles } = useThemeStyles(createStyles);

  return (
    <Card padded={false} testID={`project-card-${project.id}`}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={[project.title, project.status.value, project.branch].filter(Boolean).join(", ")}
          onPress={onPress}
          onLongPress={onMore}
          style={styles.main}
          testID={`project-card-${project.id}-open`}
        >
          <ProjectMark icon={project.tag.icon} />
          <View style={styles.titles}>
            <Text variant="bodyStrong" numberOfLines={1}>
              {project.title}
            </Text>
            <Text variant="bodySmall" color="textSecondary" numberOfLines={1}>
              {project.tag.value}
            </Text>
          </View>
        </Pressable>
        <IconButton icon={ChatsCircleIcon} label={PROJECTS_TAB_COPY.askClaude(project.title)} onPress={onChat} testID={`project-card-${project.id}-chat`} />
        <IconButton icon={DotsThreeIcon} label={PROJECTS_TAB_COPY.more(project.title)} onPress={onMore} testID={`project-card-${project.id}-menu`} />
      </View>
      <Pressable accessible={false} onPress={onPress} onLongPress={onMore} style={styles.details}>
        <View style={styles.chips}>
          <Chip label={project.status.value} tone={project.status.tone ?? "neutral"} />
          {project.branch ? <Chip icon={GitBranchIcon} label={project.branch} /> : null}
          {project.dirty ? <Chip label={PROJECTS_TAB_COPY.dirty} tone="warning" /> : null}
          {project.confidential ? <Chip icon={LockSimpleIcon} label={PROJECTS_TAB_COPY.confidential} /> : null}
        </View>
        {project.subtitle ? (
          <Text variant="caption" color="textTertiary" numberOfLines={1}>
            {project.subtitle}
          </Text>
        ) : null}
      </Pressable>
    </Card>
  );
};

export default ProjectCard;
