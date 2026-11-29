import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'happy-dom',
    setupFiles: ['tests/support/setup.ts'],
    // Where a try's scratch files and the packed tarballs go, uncommitted.
    exclude: [...configDefaults.exclude, 'tmp/**']
  }
});
