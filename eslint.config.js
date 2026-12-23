import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";
import eslintPluginPrettierRecommended from "eslint-plugin-prettier/recommended";
import devQualBaseline from "./dev-qual/guidance/languages/typescript/tools/eslint-baseline.mjs";

export default defineConfig([
  // .claude holds sub-agents' git worktrees, each checked in its own right
  globalIgnores(["dist", "dev-qual", ".react-router", "docs/tsdoc", "docs-static", "docs/.vitepress/cache", ".claude"]),
  {
    files: ["**/*.{ts,tsx}"],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    rules: {
      "@typescript-eslint/indent": "off", // Explicitly disable indent rule to avoid conflict with Prettier
    },
  },
  eslintPluginPrettierRecommended,
  {
    rules: {
      "prettier/prettier": "warn",
    },
  },
  // Browser specs take `test` from the fixture that records the browser console, so no test escapes the capture
  {
    files: ["tests/browser/**/*.ts"],
    ignores: ["tests/browser/fixtures/test.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@playwright/test",
              importNames: ["test"],
              message: "Import test from tests/browser/fixtures/test.ts, which records the browser console.",
            },
          ],
        },
      ],
    },
  },
  // dev-qual baseline last, so nothing after it can weaken it
  ...devQualBaseline,
]);
