import type { Icon, IconProps } from "phosphor-react-native";
import Svg, { Path } from "react-native-svg";

import { BRAND_LOGO_PATHS, type BrandLogoSlug } from "./paths";

const VIEW_BOX = "0 0 24 24";
const DEFAULT_SIZE = 24;
const DEFAULT_COLOR = "#000";

const cache = new Map<BrandLogoSlug, Icon>();

/** A brand logo as a Phosphor-compatible icon, so it fits wherever an `Icon` does (tiles, rows, buttons). */
export function brandLogo(slug: BrandLogoSlug): Icon {
  const cached = cache.get(slug);
  if (cached) return cached;
  const Logo = ({ size = DEFAULT_SIZE, color = DEFAULT_COLOR, style, testID }: IconProps) => (
    <Svg width={size} height={size} viewBox={VIEW_BOX} style={style} testID={testID}>
      <Path fill={color} d={BRAND_LOGO_PATHS[slug]} />
    </Svg>
  );
  Logo.displayName = `BrandLogo(${slug})`;
  cache.set(slug, Logo);
  return Logo;
}

export type { BrandLogoSlug };
