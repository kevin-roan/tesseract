import type { Icon, IconProps } from "phosphor-react-native";
import Svg, { Path } from "react-native-svg";

import { IconSize } from "@/theme";

const VIEW_BOX = "0 0 24 24";
const STROKE_WIDTH = 1.75;
const DEFAULT_COLOR = "#000";

/** A line drawing on a 24×24 grid as a Phosphor-compatible icon, painted in the icon color. */
export function strokeIcon(name: string, paths: readonly string[]): Icon {
  const StrokeIcon = ({ size = IconSize.md, color = DEFAULT_COLOR, style, testID }: IconProps) => (
    <Svg width={size} height={size} viewBox={VIEW_BOX} style={style} testID={testID ?? `stroke-icon-${name}`}>
      {paths.map((path) => (
        <Path key={path} d={path} fill="none" stroke={color} strokeWidth={STROKE_WIDTH} strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </Svg>
  );
  StrokeIcon.displayName = `StrokeIcon(${name})`;
  return StrokeIcon;
}
