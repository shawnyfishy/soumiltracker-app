import { defineConfig, mergeConfig } from 'vitest/config';
import base from './vitest.config.ts';

// The whole suite, writing down every SQL text it sends. Used by `npm run check:sql`.
export default mergeConfig(base, defineConfig({ test: { setupFiles: ['test/sql/record.ts'] } }));
