/**
 * Adds a second small program to the Xcode project, such as the widget or the share sheet. iOS runs those apart
 * from the app, so each needs its own files, settings and rights. The two plugins that use this say which.
 */
const fs = require('fs');
const path = require('path');
const {
  withDangerousMod,
  withEntitlementsPlist,
  withInfoPlist,
  withXcodeProject,
} = require('expo/config-plugins');
const plist = require('@expo/plist').default;

const groupKey = 'com.apple.security.application-groups';
const groupOf = (config) => `group.${config.ios.bundleIdentifier}`;

/**
 * Adds an extension to the Xcode project, with a folder it shares with the app.
 *
 * `target` names the target and its folder, and `id` is added to the app's own bundle ID. `code` and
 * `resources` are paths from the root of the repository, and `point` is the NSExtension part of Info.plist.
 */
module.exports = (config, { target, id, code, resources, frameworks, point, info = {} }) => {
  // Xcode mixes up files with one name, and both extensions have some of the same.
  const nameOf = (file) => `${target}-${path.basename(file)}`;
  const names = (files) => files.map(nameOf);

  /** Copies the extension's files, and writes its settings. */
  const withFiles = (config) =>
    withDangerousMod(config, [
      'ios',
      (mod) => {
        const { projectRoot, platformProjectRoot } = mod.modRequest;
        const folder = path.join(platformProjectRoot, target);
        fs.mkdirSync(folder, { recursive: true });
        for (const file of [...code, ...resources]) {
          fs.copyFileSync(path.join(projectRoot, file), path.join(folder, nameOf(file)));
        }
        const settings = {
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
          NSExtension: point,
          UIAppFonts: names(resources),
          ...info,
        };
        fs.writeFileSync(path.join(folder, 'Info.plist'), plist.build(settings));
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

      const files = [...names(code), ...names(resources), 'Info.plist', `${target}.entitlements`];
      const group = project.addPbxGroup(files, target, target);
      project.addToPbxGroup(group.uuid, project.getFirstProject().firstProject.mainGroup);

      const { uuid } = project.addTarget(
        target,
        'app_extension',
        target,
        `${mod.ios.bundleIdentifier}.${id}`,
      );
      project.addBuildPhase(names(code), 'PBXSourcesBuildPhase', 'Sources', uuid);
      project.addBuildPhase(names(resources), 'PBXResourcesBuildPhase', 'Resources', uuid);
      project.addBuildPhase(frameworks, 'PBXFrameworksBuildPhase', 'Frameworks', uuid);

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
          TARGETED_DEVICE_FAMILY: mod.ios.supportsTablet ? '"1,2"' : '"1"',
          ...(configurations[value].name === 'Release'
            ? {
                SWIFT_COMPILATION_MODE: 'wholemodule',
                SWIFT_OPTIMIZATION_LEVEL: '"-O"',
              }
            : { SWIFT_OPTIMIZATION_LEVEL: '"-Onone"' }),
        });
      }
      return mod;
    });

  config = withInfoPlist(config, (mod) => {
    mod.modResults.GlanceGroup = groupOf(mod);
    return mod;
  });
  config = withEntitlementsPlist(config, (mod) => {
    mod.modResults[groupKey] = [groupOf(mod)];
    return mod;
  });
  return withTarget(withFiles(config));
};
