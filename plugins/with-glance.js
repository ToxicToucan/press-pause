const fs = require('fs');
const path = require('path');
const {
  withDangerousMod,
  withEntitlementsPlist,
  withInfoPlist,
  withXcodeProject,
} = require('expo/config-plugins');
const plist = require('@expo/plist').default;

/** The name of the extension's target and its folder in the Xcode project. */
const target = 'GlanceWidgets';
/** In assets/fonts, copied whole. */
const fonts = ['DepartureMono-Regular.otf', 'fusion-pixel/fusion-pixel-12px-proportional-ja.ttf'];
const fontFiles = fonts.map((font) => path.basename(font));
const groupKey = 'com.apple.security.application-groups';

const groupOf = (config) => `group.${config.ios.bundleIdentifier}`;
const swiftFiles = (root) => [
  path.join(root, 'modules/glance/ios/Shared.swift'),
  ...fs
    .readdirSync(path.join(root, 'modules/glance/widget'))
    .filter((file) => file.endsWith('.swift'))
    .sort()
    .map((file) => path.join(root, 'modules/glance/widget', file)),
];

/** Copies the extension's code and fonts, and writes its settings. */
const withFiles = (config) =>
  withDangerousMod(config, [
    'ios',
    (mod) => {
      const { projectRoot, platformProjectRoot } = mod.modRequest;
      const folder = path.join(platformProjectRoot, target);
      fs.mkdirSync(folder, { recursive: true });
      const fontPaths = fonts.map((font) => path.join(projectRoot, 'assets/fonts', font));
      for (const file of [...swiftFiles(projectRoot), ...fontPaths]) {
        fs.copyFileSync(file, path.join(folder, path.basename(file)));
      }
      const info = {
        CFBundleDevelopmentRegion: '$(DEVELOPMENT_LANGUAGE)',
        CFBundleDisplayName: mod.name,
        CFBundleExecutable: '$(EXECUTABLE_NAME)',
        CFBundleIdentifier: '$(PRODUCT_BUNDLE_IDENTIFIER)',
        CFBundleInfoDictionaryVersion: '6.0',
        CFBundleName: '$(PRODUCT_NAME)',
        CFBundlePackageType: 'XPC!',
        // iOS wants these to be the same as the app's.
        CFBundleShortVersionString: mod.version ?? '1.0',
        CFBundleVersion: mod.ios.buildNumber ?? '1',
        GlanceGroup: groupOf(mod),
        NSExtension: { NSExtensionPointIdentifier: 'com.apple.widgetkit-extension' },
        UIAppFonts: fontFiles,
      };
      fs.writeFileSync(path.join(folder, 'Info.plist'), plist.build(info));
      fs.writeFileSync(
        path.join(folder, `${target}.entitlements`),
        plist.build({ [groupKey]: [groupOf(mod)] }),
      );
      return mod;
    },
  ]);

const withTarget = (config) =>
  withXcodeProject(config, (mod) => {
    const project = mod.modResults;
    if (project.pbxTargetByName(target)) return mod;
    const objects = project.hash.project.objects;
    // Without these two, addTarget leaves out that the app needs the extension.
    objects.PBXTargetDependency ??= {};
    objects.PBXContainerItemProxy ??= {};

    const code = swiftFiles(mod.modRequest.projectRoot).map((file) => path.basename(file));
    const files = [...code, ...fontFiles, 'Info.plist', `${target}.entitlements`];
    const group = project.addPbxGroup(files, target, target);
    project.addToPbxGroup(group.uuid, project.getFirstProject().firstProject.mainGroup);

    const { uuid } = project.addTarget(
      target,
      'app_extension',
      target,
      `${mod.ios.bundleIdentifier}.widgets`,
    );
    project.addBuildPhase(code, 'PBXSourcesBuildPhase', 'Sources', uuid);
    project.addBuildPhase(fontFiles, 'PBXResourcesBuildPhase', 'Resources', uuid);
    project.addBuildPhase(
      ['WidgetKit.framework', 'SwiftUI.framework'],
      'PBXFrameworksBuildPhase',
      'Frameworks',
      uuid,
    );

    const { buildConfigurationList } = project.pbxNativeTargetSection()[uuid];
    const lists = project.pbxXCConfigurationList();
    const configurations = project.pbxXCBuildConfigurationSection();
    for (const { value } of lists[buildConfigurationList].buildConfigurations) {
      Object.assign(configurations[value].buildSettings, {
        APPLICATION_EXTENSION_API_ONLY: 'YES',
        CLANG_ENABLE_MODULES: 'YES',
        CODE_SIGN_ENTITLEMENTS: `${target}/${target}.entitlements`,
        CODE_SIGN_STYLE: 'Automatic',
        CURRENT_PROJECT_VERSION: `"${mod.ios.buildNumber ?? '1'}"`,
        GENERATE_INFOPLIST_FILE: 'NO',
        INFOPLIST_FILE: `${target}/Info.plist`,
        IPHONEOS_DEPLOYMENT_TARGET: '16.4',
        MARKETING_VERSION: `"${mod.version ?? '1.0'}"`,
        SKIP_INSTALL: 'YES',
        SWIFT_VERSION: '5.0',
        TARGETED_DEVICE_FAMILY: '"1,2"',
        ...(configurations[value].name === 'Release'
          ? { SWIFT_COMPILATION_MODE: 'wholemodule', SWIFT_OPTIMIZATION_LEVEL: '"-O"' }
          : { SWIFT_OPTIMIZATION_LEVEL: '"-Onone"' }),
      });
    }
    return mod;
  });

/** Adds the widget extension from modules/glance: the timer in the Island and the Home Screen widget. */
module.exports = (config) => {
  config = withInfoPlist(config, (mod) => {
    mod.modResults.NSSupportsLiveActivities = true;
    mod.modResults.GlanceGroup = groupOf(mod);
    return mod;
  });
  config = withEntitlementsPlist(config, (mod) => {
    mod.modResults[groupKey] = [groupOf(mod)];
    return mod;
  });
  return withTarget(withFiles(config));
};
