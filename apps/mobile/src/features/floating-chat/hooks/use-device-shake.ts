import { useEffect, useRef } from "react";
import { AppState } from "react-native";
import { Accelerometer } from "expo-sensors";

import { SHAKE } from "../utils/constants";
import { detectShake, RESTING } from "../utils/shake";

/** Calls back when the phone is shaken while the app is in front; the sensor is off the rest of the time. */
export function useDeviceShake(onShake: () => void, enabled = true): void {
  const callback = useRef(onShake);

  useEffect(() => {
    callback.current = onShake;
  }, [onShake]);

  useEffect(() => {
    if (!enabled) return;
    let shake = RESTING;
    let sensor: ReturnType<typeof Accelerometer.addListener> | null = null;
    const start = () => {
      if (sensor) return;
      shake = RESTING;
      Accelerometer.setUpdateInterval(SHAKE.intervalMs);
      sensor = Accelerometer.addListener((sample) => {
        const next = detectShake(shake, sample, Date.now());
        shake = next.state;
        if (next.shaken) callback.current();
      });
    };
    const stop = () => {
      sensor?.remove();
      sensor = null;
    };
    if (AppState.currentState === "active") start();
    const subscription = AppState.addEventListener("change", (state) => (state === "active" ? start() : stop()));
    return () => {
      stop();
      subscription.remove();
    };
  }, [enabled]);
}
