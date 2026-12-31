/** Adds the share sheet from modules/share-in, and says for what kinds of things it shows up. */
const withExtension = require('./extension-target');

const has = (test) => `ANY $attachment.registeredTypeIdentifiers ${test}`;

/**
 * What the share sheet offers the app for: pictures, web pages and plain words. Apple's simple list of
 * switches would take a backup for words too, and the app already opens those by itself.
 */
const rule = `SUBQUERY(extensionItems, $item,
  $item.attachments.@count <= 10 AND
  SUBQUERY($item.attachments, $attachment,
    ${has('UTI-CONFORMS-TO "public.image"')} OR
    ${has('UTI-EQUALS "public.url"')} OR
    ${has('UTI-EQUALS "public.plain-text"')}
  ).@count >= 1
).@count >= 1`.replace(/\s+/g, ' ');

/** Adds the share extension from modules/share-in: Press Pause in the share sheet of other apps. */
module.exports = (config) =>
  withExtension(config, {
    target: 'ShareSheet',
    id: 'share',
    code: [
      'modules/glance/ios/SharedGroup.swift',
      'modules/share-in/ios/Parcel.swift',
      'modules/share-in/extension/ShareController.swift',
    ],
    resources: ['assets/fonts/DepartureMono-Regular.otf'],
    frameworks: ['UIKit.framework', 'UniformTypeIdentifiers.framework'],
    point: {
      NSExtensionPointIdentifier: 'com.apple.share-services',
      NSExtensionPrincipalClass: '$(PRODUCT_MODULE_NAME).ShareController',
      NSExtensionAttributes: { NSExtensionActivationRule: rule },
    },
    info: { ShareInScheme: config.scheme },
  });
