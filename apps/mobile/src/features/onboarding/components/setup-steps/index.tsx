import { View } from "react-native";

import CodeBlock from "@/components/ui/code-block";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import type { SetupStep } from "../../utils/content";
import createStyles from "./styles";

export type SetupStepsProps = { steps: readonly SetupStep[] };

const SetupSteps = ({ steps }: SetupStepsProps) => {
  const { styles } = useThemeStyles(createStyles);
  return (
    <View style={styles.steps}>
      {steps.map((step, position) => (
        <View key={step.id} style={styles.step} testID={`setup-step-${step.id}`}>
          <View style={styles.index}>
            <Text variant="caption" color="textSecondary" tabular>
              {position + 1}
            </Text>
          </View>
          <View style={styles.body}>
            <Text variant="bodyStrong">{step.title}</Text>
            <Text variant="bodySmall" color="textSecondary">
              {step.message}
            </Text>
            {step.command ? (
              <View style={styles.command}>
                <CodeBlock code={step.command} testID={`setup-command-${step.id}`} />
              </View>
            ) : null}
          </View>
        </View>
      ))}
    </View>
  );
};

export default SetupSteps;
