import eslint from "@eslint/js";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";

export default tseslint.config(
  {
    ignores: [
      "dist/**",
      ".output/**",
      ".vercel/output/**",
      "node_modules/**",
      "coverage/**",
      "client/public/**",
      "client/src/components/ui/**",
      "*.config.js",
      "test-results/**",
      "playwright-report/**",
    ],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.{ts,tsx}"],
    plugins: { "react-hooks": reactHooks, "react-refresh": reactRefresh },
    rules: {
      "no-undef": "off",
      "no-useless-assignment": "off",
      "prefer-const": "off",
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-require-imports": "off",
      "@typescript-eslint/no-unused-vars": "off",
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "error",
      "react-refresh/only-export-components": "off",
    },
  },
  {
    files: [
      "client/src/pages/Empower18.tsx",
      "client/src/pages/workspace/**/*.{ts,tsx}",
      "scripts/{verify,check-architecture}.ts",
      "client/src/_core/authSessionStore*.ts",
      "tests/**/*.ts",
    ],
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unused-vars": "error",
      "no-restricted-syntax": [
        "error",
        {
          selector: "TSAsExpression[typeAnnotation.type='TSNeverKeyword']",
          message: "Validate or narrow the value instead of asserting never.",
        },
      ],
      "no-warning-comments": [
        "error",
        { terms: ["@ts-ignore", "@ts-nocheck"], location: "anywhere" },
      ],
    },
  },
  {
    files: ["**/*.{js,cjs,mjs}"],
    rules: {
      "no-undef": "off",
      "no-unused-vars": "off",
      "no-useless-assignment": "off",
    },
  }
);
