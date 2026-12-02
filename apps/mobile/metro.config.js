const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, "../..");

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(projectRoot);

// Watch all workspace packages in the npm workspaces monorepo while preserving Expo defaults
config.watchFolders = Array.from(
  new Set([...(config.watchFolders ?? []), monorepoRoot])
);

// Resolve packages from both apps/mobile/node_modules and root hoisted node_modules
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, "node_modules"),
  path.resolve(monorepoRoot, "node_modules"),
];

// Required for hoisted npm workspaces on Windows
config.resolver.disableHierarchicalLookup = false;

module.exports = config;
