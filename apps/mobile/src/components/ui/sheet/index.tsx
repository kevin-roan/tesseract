import { useCallback, useEffect, useRef, type ReactNode, type RefObject } from "react";
import { Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View } from "react-native";
import { GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated from "react-native-reanimated";
import { XIcon } from "phosphor-react-native";

import { useExitMount } from "@/hooks/use-exit-mount";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import IconButton from "../icon-button";
import Text from "../text";
import createStyles from "./styles";
import { SheetRevealContext } from "./reveal-context";
import { useSheetInsets } from "./use-sheet-insets";
import { useSheetMotion } from "./use-sheet-motion";

export type SheetProps = {
  visible: boolean;
  onClose: () => void;
  /** After the sheet is gone; open pickers or push screens here. */
  onDismissed?: () => void;
  title?: string;
  children: ReactNode;
  /** Pinned below the content. */
  footer?: ReactNode;
  /** Scrolls the content. Turn off for a sheet that holds its own list. */
  scroll?: boolean;
  /** Full-bleed content, e.g. rows. */
  flush?: boolean;
  avoidKeyboard?: boolean;
  closeLabel?: string;
  testID?: string;
};

const Sheet = ({
  visible,
  onClose,
  onDismissed,
  title,
  children,
  footer,
  scroll = true,
  flush = false,
  avoidKeyboard = false,
  closeLabel = "Close",
  testID,
}: SheetProps) => {
  const { styles } = useThemeStyles(createStyles);
  const { pan, scrimStyle, sheetStyle, duration } = useSheetMotion(visible, onClose);
  const isIos = Platform.OS === "ios";
  const mounted = useExitMount(visible, duration, isIos ? undefined : onDismissed);
  const { sizeStyle, bottomStyle } = useSheetInsets(avoidKeyboard && mounted);
  const contentStyle = flush ? styles.flush : styles.content;

  // Lower the keyboard along with the sheet rather than after it.
  const closing = avoidKeyboard && mounted && !visible;
  useEffect(() => {
    if (closing) Keyboard.dismiss();
  }, [closing]);

  const scrollRef = useRef<ScrollView>(null);
  const reveal = useCallback((target: RefObject<View | null>) => {
    // Wait for the keyboard to finish resizing the scroll area before measuring.
    setTimeout(() => {
      const scroller = scrollRef.current;
      const inner = scroller?.getInnerViewNode();
      if (!scroller || !inner || !target.current) return;
      target.current.measureLayout(
        inner,
        (_x, y) => scroller.scrollTo({ y: Math.max(y - 96, 0), animated: true }),
        () => undefined,
      );
    }, 300);
  }, []);

  return (
    <Modal
      visible={mounted}
      transparent
      animationType="none"
      onRequestClose={onClose}
      onDismiss={isIos ? onDismissed : undefined}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <GestureHandlerRootView style={styles.root}>
          <KeyboardAvoidingView
            style={styles.root}
            // iOS pads the sheet itself (useSheetInsets), so its surface runs on behind the keyboard.
            behavior={isIos ? undefined : "padding"}
            enabled={avoidKeyboard && !isIos}
            testID={testID}
          >
            <Animated.View style={[styles.scrim, scrimStyle]}>
              <Pressable style={styles.root} onPress={onClose} accessibilityRole="button" accessibilityLabel={closeLabel} />
            </Animated.View>
            <Animated.View style={[styles.sheet, sizeStyle, sheetStyle]} accessibilityViewIsModal>
              <Animated.View style={[styles.scroll, bottomStyle]}>
                <GestureDetector gesture={pan}>
                  <View collapsable={false}>
                    <View style={styles.grip}>
                      <View style={styles.handle} />
                    </View>
                    {title ? (
                      <View style={styles.header}>
                        <Text variant="h3" numberOfLines={1} accessibilityRole="header" style={styles.title}>
                          {title}
                        </Text>
                        <IconButton icon={XIcon} label={closeLabel} onPress={onClose} />
                      </View>
                    ) : null}
                  </View>
                </GestureDetector>
                {scroll ? (
                  <ScrollView ref={scrollRef} style={styles.scroll} contentContainerStyle={contentStyle} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false}>
                    <SheetRevealContext.Provider value={reveal}>{children}</SheetRevealContext.Provider>
                  </ScrollView>
                ) : (
                  <View style={[styles.scroll, contentStyle]}>{children}</View>
                )}
                {footer ? <View style={styles.footer}>{footer}</View> : null}
              </Animated.View>
            </Animated.View>
          </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
};

export default Sheet;
