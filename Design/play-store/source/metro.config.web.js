// For store screenshots only: copy to my-app/metro.config.js, capture, then delete it (see capture.js).
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');
const config = getDefaultConfig(__dirname);
// zustand's ESM build uses import.meta, which the classic web script tag rejects.
config.resolver.unstable_conditionNames = ["browser", "require", "react-native"];
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform === 'web' && moduleName === 'react-native-pdf') {
    return { type: 'sourceFile', filePath: path.join(__dirname, 'pdf-web-stub.js') };
  }
  return context.resolveRequest(context, moduleName, platform);
};
module.exports = config;
