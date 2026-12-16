/** @type {import('@expo/fingerprint').Config} */
module.exports = {
  // The masked-view dir hashes differently on EAS than locally (Android autolinking),
  // which fails the runtime-version check in the "Configure expo-updates" build phase.
  ignorePaths: ['**/node_modules/@react-native-masked-view/masked-view/**'],
};
