import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // The tests empty their database, so they never use the one from .env
    // and keep their emails in memory, whatever .env says
    env: {
      DB_NAME: process.env.TEST_DB_NAME ?? 'pm_db_test',
      MAIL_PROVIDER: 'memory',
      REMINDERS: 'off',
      CRON_SECRET: 'test-cron-secret',
      FRONTEND_URL: 'https://app.test',
    },
    fileParallelism: false,
  },
});
