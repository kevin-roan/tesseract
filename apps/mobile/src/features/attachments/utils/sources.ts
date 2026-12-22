import type { UploadKind } from "@tesseract/protocol";
import {
  CameraIcon,
  ClipboardIcon,
  CropIcon,
  FileIcon,
  FilePdfIcon,
  ImageIcon,
  ImagesIcon,
  ShareNetworkIcon,
  MicrophoneIcon,
  type Icon,
} from "phosphor-react-native";

import type { ComposerOption } from "@/features/chat/utils/options";

import type { AttachSource, PickerSource } from "../types";

export const PICKER_SOURCES: readonly PickerSource[] = ["library", "camera", "files", "clipboard"];

export const SOURCE_LABELS: Record<AttachSource, string> = {
  library: "Photo library",
  camera: "Camera",
  files: "Files",
  clipboard: "Clipboard",
  capture: "Screen capture",
  share: "Shared",
};

export const SOURCE_ICONS: Record<AttachSource, Icon> = {
  library: ImagesIcon,
  camera: CameraIcon,
  files: FileIcon,
  clipboard: ClipboardIcon,
  capture: CropIcon,
  share: ShareNetworkIcon,
};

export const ATTACH_OPTIONS: ComposerOption[] = [
  { id: "library", label: "Photo library", description: "Pick one or more photos", icon: ImagesIcon },
  { id: "camera", label: "Camera", description: "Take a photo", icon: CameraIcon },
  { id: "files", label: "Files", description: "PDFs, documents, logs and more", icon: FileIcon },
  { id: "clipboard", label: "Paste image", description: "Attach the image you copied", icon: ClipboardIcon },
];

/** Only where the capture flow is on screen to answer it. */
export const CAPTURE_OPTION: ComposerOption = { id: "capture", label: "Capture", description: "Crop part of this screen, or grab its text", icon: CropIcon };

export const KIND_ICONS: Record<UploadKind, Icon> = {
  image: ImageIcon,
  pdf: FilePdfIcon,
  audio: MicrophoneIcon,
  file: FileIcon,
};

export function isPickerSource(value: string): value is PickerSource {
  return (PICKER_SOURCES as readonly string[]).includes(value);
}
