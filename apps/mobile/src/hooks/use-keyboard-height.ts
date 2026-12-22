import { useEffect, useState } from 'react';
import { Easing, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { AppState, Dimensions, Keyboard, LayoutAnimation, Platform, type KeyboardEvent } from 'react-native';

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
  // A did-event can carry an older frame than the last will-event (the suggestion bar appearing while the keyboard
  // slides in), so it only fills in when no will-event said where the keyboard went (an interactive dismiss cut short).
  Keyboard.addListener('keyboardDidShow', (event) => {
    if (currentCover === 0) currentCover = coverOf(event.endCoordinates.screenY);
  });
  Keyboard.addListener('keyboardDidHide', () => {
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
    let target = -1;
    const apply = (next: number, event?: KeyboardEvent) => {
      target = next;
      cover.set(event?.duration ? withTiming(next, { duration: event.duration, easing: KEYBOARD_EASING }) : next);
    };
    const change = Keyboard.addListener('keyboardWillChangeFrame', (event) => apply(coverOf(event.endCoordinates.screenY), event));
    const hide = Keyboard.addListener('keyboardWillHide', (event) => apply(0, event));
    // The keyboard can be shown or hidden without a will-event (an interactive dismiss cut short), so settle on the
    // did-events too, but on the latest known frame: the did-show frame can be stale and would leave the composer under the keyboard.
    // Already heading there (mid-animation, say): leave it alone.
    const settle = () => {
      if (currentCover !== target) apply(currentCover);
    };
    const didShow = Keyboard.addListener('keyboardDidShow', settle);
    const didHide = Keyboard.addListener('keyboardDidHide', settle);
    const didChange = Keyboard.addListener('keyboardDidChangeFrame', settle);
    // Events queued while the app was in the background (switching apps with the keyboard up) can land out of order.
    const resume = AppState.addEventListener('change', (state) => {
      if (state === 'active') settle();
    });
    settle();
    return () => {
      change.remove();
      hide.remove();
      didShow.remove();
      didHide.remove();
      didChange.remove();
      resume.remove();
    };
  }, [active, cover]);

  return cover;
}
