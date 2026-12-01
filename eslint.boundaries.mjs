/**
 * Shared ESLint flat-config boundary rules for the HabitFlow monorepo.
 *
 * Encodes the hard dependency boundaries defined in
 * docs/PLAN-habitflow-mobile-app.md (Section 3.2):
 *   1. packages/core & packages/ai-contracts — pure TypeScript only
 *   2. packages/storage & packages/sync-engine — adapter-only, no platform DB/UI libs
 *   3. packages/controllers — headless React + Zustand, no web/native UI primitives
 *   4. apps/mobile — no apps/web, Next.js, or Dexie imports
 *   5. apps/web — no React Native / Expo / mobile app imports
 */

/** @type {import("eslint").Linter.Config} */
export const coreAndAiBoundaryConfig = {
  name: "habitflow/boundaries-core-and-ai",
  files: [
    "packages/core/**/*.{ts,tsx,js,mjs,cjs}",
    "packages/ai-contracts/**/*.{ts,tsx,js,mjs,cjs}",
  ],
  rules: {
    "no-restricted-imports": [
      "error",
      {
        paths: [
          {
            name: "react",
            message:
              "packages/core and packages/ai-contracts must remain pure TypeScript with no React imports.",
          },
          {
            name: "react-dom",
            message:
              "packages/core and packages/ai-contracts must not import react-dom.",
          },
          {
            name: "react-native",
            message:
              "packages/core and packages/ai-contracts must not import react-native.",
          },
          {
            name: "dexie",
            message:
              "packages/core and packages/ai-contracts must not import dexie.",
          },
          {
            name: "sonner",
            message:
              "packages/core and packages/ai-contracts must not import UI toast libraries (sonner).",
          },
          {
            name: "next",
            message:
              "packages/core and packages/ai-contracts must not import Next.js.",
          },
        ],
        patterns: [
          {
            group: ["react/*", "react-dom/*", "react-native/*"],
            message:
              "packages/core and packages/ai-contracts must remain pure TypeScript with no React/RN imports.",
          },
          {
            group: ["next/*"],
            message:
              "packages/core and packages/ai-contracts must not import from next/*.",
          },
          {
            group: ["expo-*", "expo-*/*"],
            message:
              "packages/core and packages/ai-contracts must not import Expo packages (expo-*).",
          },
        ],
      },
    ],
    "no-restricted-globals": [
      "error",
      {
        name: "window",
        message:
          "packages/core and packages/ai-contracts must not reference browser globals (window). Inject an adapter instead.",
      },
      {
        name: "document",
        message:
          "packages/core and packages/ai-contracts must not reference browser globals (document). Inject an adapter instead.",
      },
      {
        name: "localStorage",
        message:
          "packages/core and packages/ai-contracts must not reference localStorage. Inject a KeyValueStorageAdapter instead.",
      },
    ],
  },
};

/** @type {import("eslint").Linter.Config} */
export const storageAndSyncBoundaryConfig = {
  name: "habitflow/boundaries-storage-and-sync",
  files: [
    "packages/storage/**/*.{ts,tsx,js,mjs,cjs}",
    "packages/sync-engine/**/*.{ts,tsx,js,mjs,cjs}",
  ],
  rules: {
    "no-restricted-imports": [
      "error",
      {
        paths: [
          {
            name: "react-dom",
            message:
              "packages/storage and packages/sync-engine must not import react-dom.",
          },
          {
            name: "dexie",
            message:
              "packages/storage and packages/sync-engine must depend on LocalDatabaseAdapter, never directly on dexie.",
          },
          {
            name: "expo-sqlite",
            message:
              "packages/storage and packages/sync-engine must depend on LocalDatabaseAdapter, never directly on expo-sqlite.",
          },
          {
            name: "sonner",
            message:
              "packages/storage and packages/sync-engine must not import UI libraries (sonner).",
          },
          {
            name: "next",
            message:
              "packages/storage and packages/sync-engine must not import Next.js.",
          },
        ],
        patterns: [
          {
            group: ["react-dom/*"],
            message:
              "packages/storage and packages/sync-engine must not import react-dom.",
          },
          {
            group: ["next/*"],
            message:
              "packages/storage and packages/sync-engine must not import from next/*.",
          },
          {
            group: ["expo-sqlite/*"],
            message:
              "packages/storage and packages/sync-engine must not import expo-sqlite.",
          },
        ],
      },
    ],
  },
};

/** @type {import("eslint").Linter.Config} */
export const controllersBoundaryConfig = {
  name: "habitflow/boundaries-controllers",
  files: ["packages/controllers/**/*.{ts,tsx,js,mjs,cjs}"],
  rules: {
    "no-restricted-imports": [
      "error",
      {
        paths: [
          {
            name: "react-dom",
            message:
              "packages/controllers must remain platform-agnostic (no react-dom).",
          },
          {
            name: "dexie",
            message:
              "packages/controllers must use injected LocalDatabaseAdapter rather than importing dexie.",
          },
          {
            name: "sonner",
            message:
              "packages/controllers must use an injected ToastAdapter rather than importing sonner.",
          },
          {
            name: "framer-motion",
            message:
              "packages/controllers must not import web animation libraries (framer-motion).",
          },
          {
            name: "react-native",
            message:
              "packages/controllers must remain platform-agnostic (no react-native).",
          },
          {
            name: "next",
            message: "packages/controllers must not import Next.js.",
          },
        ],
        patterns: [
          {
            group: ["react-dom/*", "react-native/*"],
            message:
              "packages/controllers must remain platform-agnostic (no react-dom or react-native).",
          },
          {
            group: ["next/*"],
            message: "packages/controllers must not import from next/*.",
          },
          {
            group: ["@radix-ui/*"],
            message:
              "packages/controllers must not import web UI primitives (@radix-ui/*).",
          },
          {
            group: ["framer-motion/*"],
            message:
              "packages/controllers must not import framer-motion.",
          },
        ],
      },
    ],
  },
};

/** @type {import("eslint").Linter.Config} */
export const mobileBoundaryConfig = {
  name: "habitflow/boundaries-mobile",
  files: ["apps/mobile/**/*.{ts,tsx,js,mjs,cjs}"],
  rules: {
    "no-restricted-imports": [
      "error",
      {
        paths: [
          {
            name: "@habitflow/web",
            message: "apps/mobile must not import from @habitflow/web.",
          },
          {
            name: "dexie",
            message:
              "apps/mobile must use Expo SQLite via LocalDatabaseAdapter, never dexie.",
          },
          {
            name: "next",
            message: "apps/mobile must not import Next.js.",
          },
        ],
        patterns: [
          {
            group: ["apps/web", "apps/web/*", "**/apps/web/**"],
            message:
              "apps/mobile must not import from apps/web. Share code via packages/* instead.",
          },
          {
            group: ["@habitflow/web/*"],
            message: "apps/mobile must not import from @habitflow/web.",
          },
          {
            group: ["next/*"],
            message: "apps/mobile must not import from next/*.",
          },
        ],
      },
    ],
  },
};

/** @type {import("eslint").Linter.Config} */
export const webBoundaryConfig = {
  name: "habitflow/boundaries-web",
  files: ["**/*.{ts,tsx,js,mjs,cjs}"],
  rules: {
    "no-restricted-imports": [
      "error",
      {
        paths: [
          {
            name: "react-native",
            message: "apps/web must not import react-native.",
          },
          {
            name: "expo-sqlite",
            message: "apps/web must not import expo-sqlite.",
          },
          {
            name: "@habitflow/mobile",
            message: "apps/web must not import from @habitflow/mobile.",
          },
        ],
        patterns: [
          {
            group: ["react-native/*"],
            message: "apps/web must not import react-native.",
          },
          {
            group: ["expo-*", "expo-*/*"],
            message: "apps/web must not import Expo packages (expo-*).",
          },
          {
            group: ["apps/mobile", "apps/mobile/*", "**/apps/mobile/**"],
            message:
              "apps/web must not import from apps/mobile. Share code via packages/* instead.",
          },
        ],
      },
    ],
  },
};

/**
 * Full set of workspace boundary rules for root-level or shared monorepo ESLint configs.
 * @type {import("eslint").Linter.Config[]}
 */
export const monorepoBoundaryConfigs = [
  coreAndAiBoundaryConfig,
  storageAndSyncBoundaryConfig,
  controllersBoundaryConfig,
  mobileBoundaryConfig,
];

export default monorepoBoundaryConfigs;
