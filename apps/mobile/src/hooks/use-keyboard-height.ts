import { useEffect, useState } from 'react';
import { Easing, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { Dimensions, Keyboard, LayoutAnimation, Platform, type KeyboardEvent } from 'react-native';

const coverOf = (screenY: number) => Math.max(Dimensions.get('window').height - screenY, 0);

// Where the keyboard is heading, tracked app-wide. Keyboard.metrics() keeps the old frame until keyboardDidHide,
// so a sheet opening while the keyboard hides would otherwise start lifted above a keyboard that is gone.
let currentCover = 0;
if (Platform.OS === 'ios') {
  Keyboard.addListener('keyboardWillChangeFrame', (event) => {
    currentCover = coverOf(event.endCoordinates.screenY);
  });
  Keyboard.addListener('keyboardWillHide', () => {
    currentCover = 0;
  });
}

/**
 * How far the iOS keyboard covers the bottom of the window, animated in step with it; 0 elsewhere.
 * Reads the keyboard's own frame instead of measuring the screen, so it stays right
 * inside nested navigators where KeyboardAvoidingView over-pads.
 */
export function useKeyboardHeight(enabled = true): number {
  const active = enabled && Platform.OS === 'ios';
  const [height, setHeight] = useState(() => (active ? currentCover : 0));

  useEffect(() => {
    if (!active) return;

    const apply = (next: number, event: KeyboardEvent) => {
      if (event.duration) {
        LayoutAnimation.configureNext({
          duration: event.duration,
          update: { duration: event.duration, type: LayoutAnimation.Types.keyboard },
        });
      }
      setHeight(next);
    };
    const change = Keyboard.addListener('keyboardWillChangeFrame', (event) =>
      apply(coverOf(event.endCoordinates.screenY), event),
    );
    const hide = Keyboard.addListener('keyboardWillHide', (event) => apply(0, event));
    // An autofocused field can raise the keyboard before these listeners exist (a sheet opening), so start from its current frame.
    let live = true;
    queueMicrotask(() => {
      if (live) setHeight(currentCover);
    });

    return () => {
      live = false;
      change.remove();
      hide.remove();
    };
  }, [active]);

  return active ? height : 0;
}

/** Close to the iOS keyboard's own curve. */
const KEYBOARD_EASING = Easing.bezier(0.17, 0.59, 0.4, 0.77);

/**
 * Like `useKeyboardHeight`, but as a shared value animated on the UI thread. Unlike a global
 * LayoutAnimation, it only moves what reads it, so a composer growing while the keyboard moves
 * (an attachment added, a line wrapped) still lays out right.
 */
export function useKeyboardCover(enabled = true): SharedValue<number> {
  const active = enabled && Platform.OS === 'ios';
  const cover = useSharedValue(active ? currentCover : 0);

  useEffect(() => {
    if (!active) {
      cover.set(0);
      return;
    }
    const apply = (next: number, event?: KeyboardEvent) =>
      cover.set(event?.duration ? withTiming(next, { duration: event.duration, easing: KEYBOARD_EASING }) : next);
    const change = Keyboard.addListener('keyboardWillChangeFrame', (event) => apply(coverOf(event.endCoordinates.screenY), event));
    const hide = Keyboard.addListener('keyboardWillHide', (event) => apply(0, event));
    // The keyboard can be hidden without a will-hide event (an interactive dismiss cut short), so settle on the did-events too.
    const didShow = Keyboard.addListener('keyboardDidShow', (event) => apply(coverOf(event.endCoordinates.screenY)));
    const didHide = Keyboard.addListener('keyboardDidHide', () => apply(0));
    apply(currentCover);
    return () => {
      change.remove();
      hide.remove();
      didShow.remove();
      didHide.remove();
    };
  }, [active, cover]);

  return cover;
}
