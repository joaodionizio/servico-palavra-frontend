import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";

const eslintConfig = defineConfig([
  ...nextVitals,
  {
    plugins: { "react-hooks": nextVitals[0].plugins["react-hooks"] },
    rules: {
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/refs": "warn"
    }
  },
  globalIgnores([
    "**/.next/**",
    "out/**",
    "build/**",
    "**/next-env.d.ts",
    "playwright-report/**",
    "test-results/**"
  ])
]);

export default eslintConfig;
