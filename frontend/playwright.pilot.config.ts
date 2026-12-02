import { defineConfig } from '@playwright/test';
import designConfig from './playwright.design.config';

export default defineConfig({
  ...designConfig,
  testDir: './pilot-tests',
  outputDir: './pilot-test-results',
});
