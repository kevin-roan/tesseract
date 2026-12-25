import { showToast } from "../../components/Toast";
import { SPEECH_LABELS } from "./labels";

export const notifySpeechError = (error: string): void => void showToast(SPEECH_LABELS.failed(error));
