import { CubeIcon } from "phosphor-react-native";

import { brandLogo } from "@/components/ui/brand-logo";
import { frameworkIcon } from "@/features/sandbox/utils/icons";

describe("framework icons", () => {
  it("uses the desktop app's brand logos, and a cube for an unknown framework", () => {
    expect(frameworkIcon("expo")).toBe(brandLogo("react"));
    expect(frameworkIcon("react-native")).toBe(brandLogo("react"));
    expect(frameworkIcon("electron")).toBe(brandLogo("electron"));
    expect(frameworkIcon("next")).toBe(brandLogo("nextdotjs"));
    expect(frameworkIcon("node")).toBe(brandLogo("javascript"));
    expect(frameworkIcon("unknown")).toBe(CubeIcon);
  });
});
