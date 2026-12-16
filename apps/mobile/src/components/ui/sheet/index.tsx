import { useCallback, useContext, useRef, type ReactNode, type RefObject } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated from "react-native-reanimated";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { XIcon } from "phosphor-react-native";

import { useExitMount } from "@/hooks/use-exit-mount";
import { useKeyboardHeight } from "@/hooks/use-keyboard-height";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import IconButton from "../icon-button";
import Text from "../text";
import createStyles from "./styles";
import { SheetRevealContext } from "./reveal-context";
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
  const keyboardHeight = useKeyboardHeight(avoidKeyboard && visible);
  const contentStyle = flush ? styles.flush : styles.content;
  // Insets from the app's provider: inside an edge-to-edge Modal a SafeAreaView can read 0 and hide rows under the navigation bar.
  const insets = useContext(SafeAreaInsetsContext);
  const { height: windowHeight } = useWindowDimensions();
  // Fit the space the keyboard leaves, so the body scrolls inside it rather than running under the keyboard.
  const available = windowHeight - keyboardHeight - (insets?.top ?? 0) - 8;
  const bottomInset = keyboardHeight > 0 ? 0 : (insets?.bottom ?? 0);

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
            style={[styles.root, { paddingBottom: keyboardHeight }]}
            behavior="padding"
            enabled={avoidKeyboard && !isIos}
            testID={testID}
          >
            <Animated.View style={[styles.scrim, scrimStyle]}>
              <Pressable style={styles.root} onPress={onClose} accessibilityRole="button" accessibilityLabel={closeLabel} />
            </Animated.View>
            <Animated.View style={[styles.sheet, keyboardHeight > 0 && { maxHeight: available }, sheetStyle]} accessibilityViewIsModal>
              <View style={[styles.scroll, { paddingBottom: bottomInset }]}>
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
                  <ScrollView ref={scrollRef} style={styles.scroll} contentContainerStyle={contentStyle} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                    <SheetRevealContext.Provider value={reveal}>{children}</SheetRevealContext.Provider>
                  </ScrollView>
                ) : (
                  <View style={[styles.scroll, contentStyle]}>{children}</View>
                )}
                {footer ? <View style={styles.footer}>{footer}</View> : null}
              </View>
            </Animated.View>
          </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
};

export default Sheet;
