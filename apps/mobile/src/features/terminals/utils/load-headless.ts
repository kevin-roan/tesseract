import type * as Headless from "@xterm/headless";

/**
 * xterm reads `navigator.userAgent` and `navigator.platform` as it loads, and React Native
 * defines neither, so they are filled in before the module is required.
 */
export function loadHeadless(): typeof Headless {
  const scope = globalThis as { navigator?: { userAgent?: string; platform?: string } };
  const navigator = (scope.navigator ??= {});
  navigator.userAgent ??= "ReactNative";
  navigator.platform ??= "ReactNative";
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- must load after the lines above
  return require("@xterm/headless") as typeof Headless;
}
