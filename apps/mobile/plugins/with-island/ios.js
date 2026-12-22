const fs = require("fs");
const path = require("path");
const { IOSConfig, withDangerousMod, withEntitlementsPlist, withInfoPlist, withXcodeProject } = require("expo/config-plugins");

const APP_GROUP = "group.com.kevinroan.tesseract";
const APP_GROUPS_KEY = "com.apple.security.application-groups";
const SHORTCUTS_FILE = "IslandShortcuts.swift";

const withIslandInfo = (config) =>
  withInfoPlist(config, (config) => {
    config.modResults.NSSupportsLiveActivities = true;
    config.modResults.NSSupportsLiveActivitiesFrequentUpdates = true;
    // Voice messages recorded from the island keep recording while another app is in front.
    config.modResults.UIBackgroundModes = [...new Set([...(config.modResults.UIBackgroundModes ?? []), "audio"])];
    return config;
  });

const withIslandGroup = (config) =>
  withEntitlementsPlist(config, (config) => {
    config.modResults[APP_GROUPS_KEY] = [...new Set([...(config.modResults[APP_GROUPS_KEY] ?? []), APP_GROUP])];
    return config;
  });

const withShortcutsFile = (config) =>
  withDangerousMod(config, [
    "ios",
    (config) => {
      const { projectRoot, platformProjectRoot } = config.modRequest;
      const target = path.join(platformProjectRoot, IOSConfig.XcodeUtils.getProjectName(projectRoot), SHORTCUTS_FILE);
      fs.copyFileSync(path.join(__dirname, "ios", SHORTCUTS_FILE), target);
      return config;
    },
  ]);

/** App targets hold a single shortcuts provider, so it is linked to the app instead of living in `targets/island/_shared`. */
const withShortcutsSource = (config) =>
  withXcodeProject(config, (config) => {
    const projectName = IOSConfig.XcodeUtils.getProjectName(config.modRequest.projectRoot);
    const filepath = `${projectName}/${SHORTCUTS_FILE}`;
    if (!config.modResults.hasFile(filepath)) {
      IOSConfig.XcodeUtils.addBuildSourceFileToGroup({ filepath, groupName: projectName, project: config.modResults });
    }
    return config;
  });

module.exports = (config) => withShortcutsSource(withShortcutsFile(withIslandGroup(withIslandInfo(config))));
