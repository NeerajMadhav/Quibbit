import { defineConfig } from '@playwright/test';
/** The app uses the real microphone path, speech models and AI, so tests run one at a time. */
export default defineConfig({ testDir: 'tests/app', workers: 1, timeout: 90_000, reporter: 'list', outputDir: 'test-results/runs' });
