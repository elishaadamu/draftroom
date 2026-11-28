import { defineConfig } from "vitest/config";
import { loadEnv } from "vite";

export default defineConfig(({ mode }) => ({
  test: {
    // Loads .env.local so the access-rule tests can reach Supabase when configured.
    env: loadEnv(mode, process.cwd(), ""),
    testTimeout: 20000,
  },
}));
