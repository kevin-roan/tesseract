const { withGradleProperties } = require("expo/config-plugins");

/**
 * With TESSERACT_COMPACT_APK=1 (the `preview` profile in eas.json) the APK carries only 64-bit ARM libraries, stored
 * compressed. An APK otherwise ships every CPU type uncompressed (333 MB instead of about 70 MB). Such an APK does not
 * run on x86 emulators or 32-bit phones. Store builds are app bundles, which Google Play splits per device.
 *
 * The env is read inside the mod, so it never changes the resolved config and with it the runtime version.
 */
const COMPACT_PROPERTIES = {
  reactNativeArchitectures: "arm64-v8a",
  "expo.useLegacyPackaging": "true",
};

const setProperties = (properties, values) => [
  ...properties.filter((item) => item.type !== "property" || !(item.key in values)),
  ...Object.entries(values).map(([key, value]) => ({ type: "property", key, value })),
];

module.exports = (config) =>
  withGradleProperties(config, (mod) => {
    if (process.env.TESSERACT_COMPACT_APK === "1") mod.modResults = setProperties(mod.modResults, COMPACT_PROPERTIES);
    return mod;
  });
