import { Pressable } from "react-native";

import Text from "@/components/ui/text";
import { Timings } from "@/theme";

import { useAppMark } from "../../hooks/use-app-mark";

export type AppMarkProps = { name: string; testID?: string };

const AppMark = ({ name, testID }: AppMarkProps) => {
  const { letters, decode } = useAppMark(name);
  return (
    <Pressable onLongPress={decode} delayLongPress={Timings.longPress} testID={testID}>
      <Text variant="h2" accessibilityRole="header" accessibilityLabel={name}>
        {letters
          ? letters.map((letter, index) => (
              <Text key={index} variant="h2" color={letter.settled ? "text" : "textTertiary"}>
                {letter.char}
              </Text>
            ))
          : name}
      </Text>
    </Pressable>
  );
};

export default AppMark;
