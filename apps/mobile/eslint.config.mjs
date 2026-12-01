import tseslint from "typescript-eslint";
import { mobileBoundaryConfig } from "../../eslint.boundaries.mjs";

export default [
  {
    ignores: [
      ".expo/**",
      "android/**",
      "dist/**",
      "node_modules/**",
      "babel.config.js",
      "metro.config.js",
    ],
  },
  ...tseslint.configs.recommended,
  {
    ...mobileBoundaryConfig,
    files: ["**/*.{ts,tsx,js,mjs,cjs}"],
  },
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-unused-vars": "warn",
      "@typescript-eslint/no-require-imports": "off",
    },
  },
];
