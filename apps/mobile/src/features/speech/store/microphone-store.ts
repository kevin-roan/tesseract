import { create } from "zustand";

/** Whether something is recording: reading aloud would take the audio session from it. */
export const useMicrophoneStore = create<{ busy: boolean }>(() => ({ busy: false }));

export const setMicrophoneBusy = (busy: boolean): void => useMicrophoneStore.setState({ busy });
