const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Only the browser preview needs this: SQLite runs there as WebAssembly, which
// requires these two headers. The iPhone app uses the native SQLite module.
config.resolver.assetExts.push('wasm');
// What the downloadable voices need to read words, in assets/voices.
config.resolver.assetExts.push('bin', 'txt');
config.server.enhanceMiddleware = (middleware) => (req, res, next) => {
  res.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  return middleware(req, res, next);
};

module.exports = config;
