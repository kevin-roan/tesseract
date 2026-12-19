export const WAVEFORM = {
  height: 32,
  /** Resting height of a quiet bar, so silence still reads as a row of dots. */
  minBar: 4,
} as const;

export const RECORDING_BAR = {
  buttonSize: 32,
  iconSize: 16,
  spinnerSize: 16,
} as const;
