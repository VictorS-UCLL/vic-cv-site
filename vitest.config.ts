import { defineConfig } from 'vitest/config';

// Many tests play whole minutes of the loop. On GitHub's computers some need more than the usual 5 seconds.
export default defineConfig({ test: { testTimeout: 30_000 } });
