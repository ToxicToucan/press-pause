/* global __dirname */
const fs = require('fs');
const path = require('path');
const { withInfoPlist } = require('expo/config-plugins');

const withExtension = require('./extension-target');

const widget = 'modules/glance/widget';

/** Adds the widget extension from modules/glance: the timer in the Island and the Home Screen widget. */
module.exports = (config) => {
  config = withInfoPlist(config, (mod) => {
    mod.modResults.NSSupportsLiveActivities = true;
    return mod;
  });
  return withExtension(config, {
    target: 'GlanceWidgets',
    id: 'widgets',
    code: [
      'modules/glance/ios/Shared.swift',
      'modules/glance/ios/SharedGroup.swift',
      ...fs
        .readdirSync(path.join(__dirname, '..', widget))
        .filter((file) => file.endsWith('.swift'))
        .sort()
        .map((file) => `${widget}/${file}`),
    ],
    resources: [
      'assets/fonts/DepartureMono-Regular.otf',
      'assets/fonts/fusion-pixel/fusion-pixel-12px-proportional-ja.ttf',
    ],
    frameworks: ['WidgetKit.framework', 'SwiftUI.framework'],
    point: { NSExtensionPointIdentifier: 'com.apple.widgetkit-extension' },
  });
};
