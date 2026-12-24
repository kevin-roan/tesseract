import { useMemo, useRef, useState } from "react";
import { ScrollView, Text, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";

import Pressable from "@/components/ui/pressable";

import type { NativeTerminalController } from "../../hooks/use-native-terminal";
import { TERMINALS_COPY } from "../../utils/content";
import TerminalInputBar from "./input-bar";
import TerminalOutput from "./output";
import { LINE_HEIGHT, PADDING, styles } from "./styles";

export type NativeTerminalProps = { terminal: NativeTerminalController };

const PROBE = "0".repeat(40);
const MIN_COLS = 20;
const MIN_ROWS = 5;
const BOTTOM_SLACK = LINE_HEIGHT * 2;
/** Finger travel for one wheel notch; programs scroll a few lines per notch. */
const WHEEL_STEP = LINE_HEIGHT * 2;

/** A vertical swipe, sent on as wheel notches to a program that scrolls itself. */
function wheelSwipe(enabled: boolean, wheel: NativeTerminalController["wheel"]) {
  let travelled = 0;
  return Gesture.Pan()
    .runOnJS(true)
    .enabled(enabled)
    .activeOffsetY([-12, 12])
    .onStart(() => {
      travelled = 0;
    })
    .onUpdate(({ translationY }) => {
      const steps = Math.trunc((translationY - travelled) / WHEEL_STEP);
      travelled += steps * WHEEL_STEP;
      for (let step = 0; step < Math.abs(steps); step += 1) wheel(steps > 0 ? "up" : "down");
    });
}

const NativeTerminal = ({ terminal }: NativeTerminalProps) => {
  const { snapshot, resize, wheel } = terminal;
  const scroll = useRef<ScrollView>(null);
  const atBottom = useRef(true);
  const layout = useRef({ width: 0, height: 0, charWidth: 0 });
  const [showLatest, setShowLatest] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [held, setHeld] = useState(snapshot.lines);

  // New output would drop the selection, so the text stays as it is while something is selected.
  if (!selecting && held !== snapshot.lines) setHeld(snapshot.lines);

  const measure = (patch: Partial<typeof layout.current>) => {
    const next = Object.assign(layout.current, patch);
    if (!next.width || !next.height || !next.charWidth) return;
    resize({
      cols: Math.max(MIN_COLS, Math.floor((next.width - PADDING * 2) / next.charWidth)),
      rows: Math.max(MIN_ROWS, Math.floor((next.height - PADDING * 2) / LINE_HEIGHT)),
    });
  };

  const onScroll = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = nativeEvent;
    atBottom.current = contentOffset.y + layoutMeasurement.height >= contentSize.height - BOTTOM_SLACK;
    setShowLatest(!atBottom.current);
  };

  const follow = () => {
    if (atBottom.current && !selecting) scroll.current?.scrollToEnd({ animated: false });
  };

  const swipe = useMemo(() => wheelSwipe(snapshot.takesWheel && !selecting, wheel), [snapshot.takesWheel, selecting, wheel]);

  return (
    <GestureHandlerRootView style={styles.root} testID="native-terminal">
      <View style={styles.fill} onLayout={({ nativeEvent: { layout: box } }: LayoutChangeEvent) => measure({ width: box.width, height: box.height })}>
        <Text
          allowFontScaling={false}
          accessibilityElementsHidden
          numberOfLines={1}
          style={[styles.text, styles.probe]}
          onLayout={({ nativeEvent: { layout: box } }) => measure({ charWidth: box.width / PROBE.length })}
        >
          {PROBE}
        </Text>
        <GestureDetector gesture={swipe}>
          <ScrollView
            ref={scroll}
            style={styles.fill}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            indicatorStyle="white"
            onScroll={onScroll}
            scrollEventThrottle={32}
            onContentSizeChange={follow}
            onLayout={follow}
          >
            <TerminalOutput lines={held} onSelectingChange={setSelecting} />
          </ScrollView>
        </GestureDetector>
        {showLatest ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={TERMINALS_COPY.latest}
            haptic="tap"
            style={styles.latest}
            onPress={() => {
              atBottom.current = true;
              setShowLatest(false);
              scroll.current?.scrollToEnd({ animated: true });
            }}
          >
            <Text style={styles.keyText}>{TERMINALS_COPY.latest}</Text>
          </Pressable>
        ) : null}
      </View>
      <TerminalInputBar terminal={terminal} />
    </GestureHandlerRootView>
  );
};

export default NativeTerminal;
