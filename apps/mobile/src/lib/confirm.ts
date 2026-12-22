import { Alert } from "react-native";

export type ConfirmOptions = {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
};

export function confirm({ title, message, confirmLabel, cancelLabel = "Cancel", destructive }: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: cancelLabel, style: "cancel", onPress: () => resolve(false) },
        { text: confirmLabel, style: destructive ? "destructive" : "default", onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

export type ChooseOptions = {
  title: string;
  message: string;
  primaryLabel: string;
  secondaryLabel: string;
  cancelLabel?: string;
};

export type Choice = "primary" | "secondary" | "cancel";

export function choose({ title, message, primaryLabel, secondaryLabel, cancelLabel = "Cancel" }: ChooseOptions): Promise<Choice> {
  return new Promise((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: cancelLabel, style: "cancel", onPress: () => resolve("cancel") },
        { text: secondaryLabel, onPress: () => resolve("secondary") },
        { text: primaryLabel, onPress: () => resolve("primary") },
      ],
      { cancelable: true, onDismiss: () => resolve("cancel") },
    );
  });
}
