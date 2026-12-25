import { memo, useCallback } from "react";
import { Pressable, View, type StyleProp, type ViewStyle } from "react-native";

import { openSelectText } from "@/components/ui/select-text-sheet";
import { playHaptic } from "@/lib/haptics";
import type { ThemeColor } from "@/theme";

import { markdownToPlainText } from "./plain-text";
import { useMarkdownElements } from "./use-markdown-elements";

export type MarkdownProps = {
  /** Markdown source. */
  children: string;
  /** Ink for the reading text; links and code keep their own colors. */
  color?: ThemeColor;
  /** Long-press opens the text selector so any part or all of the block can be copied. Turn off inside another pressable. */
  copyable?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/** Markdown drawn in the app's type scale, faces and colors. Renders inline, so it nests inside lists and scroll views. */
const Markdown = ({ children, color = "text", copyable = true, style, testID }: MarkdownProps) => {
  const { elements, styles } = useMarkdownElements(children, color);
  const openCopy = useCallback(() => {
    playHaptic("selection");
    openSelectText({ text: markdownToPlainText(children), rawText: children });
  }, [children]);

  if (!copyable || !children.trim()) {
    return (
      <View style={[styles.root, style]} testID={testID}>
        {elements}
      </View>
    );
  }

  return (
    <Pressable style={[styles.root, style]} onLongPress={openCopy} accessible={false} testID={testID}>
      {elements}
    </Pressable>
  );
};

export default memo(Markdown);
