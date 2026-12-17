import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

// Tests run inside Cloudflare's own runtime, so what passes here behaves the same when live.
export default defineConfig({
  plugins: [
    cloudflareTest(async () => ({
      wrangler: { configPath: './wrangler.jsonc' },
      miniflare: { bindings: { MIGRATIONS: await readD1Migrations('./migrations') } },
    })),
  ],
  test: { include: ['test/**/*.test.ts'] },
});
