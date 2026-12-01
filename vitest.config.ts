import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.{ts,tsx}'],
    setupFiles: ['tests/setup.ts'],
    reporters: 'default',
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary'],
      include: ['src/**/*.{ts,tsx}'],
      // Figma runtime entry points cannot execute outside the sandbox.
      exclude: [
        'src/plugin/code.ts',
        'src/plugin/gateway/figmaGateway.ts',
        'src/ui/main.tsx',
        'src/ui/dev/**',
      ],
    },
  },
});
