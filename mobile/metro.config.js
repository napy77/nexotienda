const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Las reglas que comparte con la web viven un nivel más arriba.
config.watchFolders = [path.resolve(__dirname, '../compartido')];
// Y lo que esos archivos necesiten sale de acá, no del node_modules de la web.
config.resolver.nodeModulesPaths = [path.resolve(__dirname, 'node_modules')];

module.exports = config;
