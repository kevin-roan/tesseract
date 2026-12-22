import { Image, type ImageSource } from "expo-image";
import type { Icon, IconProps } from "phosphor-react-native";

import { IconSize } from "@/theme";

type ImageIconOptions = {
  name: string;
  /** Paints the image in the icon color; off keeps the image's own colors. */
  tinted?: boolean;
};

/** An image as a Phosphor-compatible icon, so it fits wherever an `Icon` does (chips, rows, buttons). */
export function imageIcon(source: ImageSource | number, { name, tinted = false }: ImageIconOptions): Icon {
  const ImageIcon = ({ size = IconSize.md, color, testID }: IconProps) => (
    <Image
      source={source}
      style={{ width: Number(size), height: Number(size) }}
      tintColor={tinted ? color : undefined}
      contentFit="contain"
      accessible={false}
      testID={testID ?? `image-icon-${name}`}
    />
  );
  ImageIcon.displayName = `ImageIcon(${name})`;
  return ImageIcon;
}
