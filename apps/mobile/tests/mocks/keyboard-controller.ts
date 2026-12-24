import { useEffect, type ReactNode } from "react";
import { act } from "@testing-library/react-native";

type Handlers = { onMove?: (event: { height: number }) => void };

const followers = new Set<Handlers>();

export * from "react-native-keyboard-controller/jest";

export const KeyboardProvider = ({ children }: { children: ReactNode }) => children;

export function useKeyboardHandler(handlers: Handlers) {
  useEffect(() => {
    followers.add(handlers);
    return () => void followers.delete(handlers);
  });
}

/** Moves the keyboard under everything that follows it. */
export const moveKeyboard = (height: number) => act(async () => followers.forEach((handlers) => handlers.onMove?.({ height })));
