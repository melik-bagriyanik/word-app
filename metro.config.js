const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// expo-sqlite on web runs SQLite as WebAssembly: Metro has to treat .wasm as an asset.
config.resolver.assetExts.push('wasm');

// ...and its worker needs SharedArrayBuffer, which browsers only allow on
// cross-origin-isolated pages. A deployed web build needs the same two headers
// from its host.
config.server.enhanceMiddleware = (middleware) => {
  return (req, res, next) => {
    res.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    middleware(req, res, next);
  };
};

module.exports = config;
