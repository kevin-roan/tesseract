import { Modal, Pressable, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { XIcon } from "phosphor-react-native";

import Header from "@/components/ui/header";
import Notice from "@/components/ui/notice";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import { useCaptureFlow } from "../../hooks/use-capture-flow";
import { CAPTURE_COPY, CAPTURE_TITLES } from "../../utils/constants";
import CaptureSourceStep from "../capture-source-step";
import CropStep from "../crop-step";
import TextConfirmStep from "../text-confirm-step";
import createStyles from "./styles";

type CaptureCardProps = { flow: ReturnType<typeof useCaptureFlow> };

const CaptureCard = ({ flow }: CaptureCardProps) => {
  const { theme, styles } = useThemeStyles(createStyles);
  const { step } = flow;
  const insets = useSafeAreaInsets();
  const picking = step.kind === "source";

  return (
    <GestureHandlerRootView style={styles.expanded}>
      <KeyboardAvoidingView
        behavior="padding"
        style={[styles.root, { paddingTop: insets.top + theme.spacing.sm, paddingBottom: insets.bottom + theme.spacing.sm }]}
      >
        <Pressable style={styles.scrim} onPress={flow.back} disabled={!picking} accessibilityRole="button" accessibilityLabel={CAPTURE_COPY.close} />
        <View style={[styles.card, !picking && styles.expanded]} testID="capture-sheet" accessibilityViewIsModal>
          <Header
            title={CAPTURE_TITLES[step.kind]}
            subtitle={picking ? CAPTURE_COPY.sourceSubtitle : undefined}
            onBack={picking ? undefined : flow.back}
            actions={picking ? [{ id: "close", icon: XIcon, label: CAPTURE_COPY.close, onPress: flow.back }] : undefined}
          />
          <View style={[styles.content, !picking && styles.expanded]}>
            {flow.error ? <Notice tone="danger" message={flow.error} actionLabel={CAPTURE_COPY.dismiss} onAction={flow.dismissError} /> : null}
            {picking ? <CaptureSourceStep options={flow.options} disabled={flow.busy} onSelect={flow.pickSource} /> : null}
            {step.kind === "crop" ? (
              <CropStep
                image={step.image}
                busy={flow.busy}
                allowSkip
                onUseImage={flow.useImage}
                onGrabText={flow.grabText}
                onSkip={flow.skipCrop}
              />
            ) : null}
            {step.kind === "text" ? <TextConfirmStep key={step.text} initialText={step.text} onConfirm={flow.confirmText} /> : null}
          </View>
        </View>
      </KeyboardAvoidingView>
    </GestureHandlerRootView>
  );
};

/** A plain Modal rather than the kit sheet: it hides without an exit animation so an app capture never contains it. */
const CaptureSheet = () => {
  const flow = useCaptureFlow();
  return (
    <Modal
      visible={flow.visible && !flow.hidden}
      transparent
      // Hiding for an app capture must be instant: a fade would still be on screen when the snapshot is taken.
      animationType={flow.hidden ? "none" : "fade"}
      onRequestClose={flow.back}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <CaptureCard flow={flow} />
    </Modal>
  );
};

export default CaptureSheet;
