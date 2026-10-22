import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Task-local restoration copies must never become additional test roots.
    include: ['tests/**/*.test.ts'],
  },
});
