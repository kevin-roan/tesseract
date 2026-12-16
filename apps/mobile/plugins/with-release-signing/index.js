const { withAppBuildGradle } = require("expo/config-plugins");

/**
 * Signs local Android release builds with the upload keystore when the TESSERACT_UPLOAD_* Gradle properties are
 * set (in ~/.gradle/gradle.properties, never in the repo). Without them the release build keeps the debug
 * signing that prebuild generates, so EAS builds (which inject their own credentials) and other machines are
 * unaffected.
 */
const MARKER = "// @tesseract/release-signing";

const RELEASE_CONFIG = `
        ${MARKER}
        if (project.hasProperty('TESSERACT_UPLOAD_STORE_FILE')) {
            release {
                storeFile file(TESSERACT_UPLOAD_STORE_FILE)
                storePassword TESSERACT_UPLOAD_STORE_PASSWORD
                keyAlias TESSERACT_UPLOAD_KEY_ALIAS
                keyPassword TESSERACT_UPLOAD_KEY_PASSWORD
            }
        }`;

const RELEASE_SIGNING_LINE =
  "signingConfig project.hasProperty('TESSERACT_UPLOAD_STORE_FILE') ? signingConfigs.release : signingConfigs.debug";

const addReleaseSigning = (gradle) => {
  if (gradle.includes(MARKER)) return gradle;
  const withConfig = gradle.replace(/signingConfigs\s*\{/, (match) => `${match}${RELEASE_CONFIG}`);
  const withRelease = withConfig.replace(
    /(release\s*\{[^}]*?)signingConfig signingConfigs\.debug/,
    `$1${RELEASE_SIGNING_LINE}`,
  );
  if (withRelease === withConfig) throw new Error("with-release-signing: release buildType not found in app/build.gradle");
  return withRelease;
};

module.exports = (config) =>
  withAppBuildGradle(config, (mod) => {
    mod.modResults.contents = addReleaseSigning(mod.modResults.contents);
    return mod;
  });

module.exports.addReleaseSigning = addReleaseSigning;
