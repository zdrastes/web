import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './visual',
  outputDir: './design-test-results',
  snapshotPathTemplate:
    '{testDir}/../../tests/legacy-baseline/reference/{arg}{ext}',
  updateSnapshots: 'none',
  use: {
    locale: 'ru-RU',
    timezoneId: 'Europe/Moscow',
    colorScheme: 'light',
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  },
  expect: {
    toHaveScreenshot: {
      threshold: 0,
      maxDiffPixels: 0,
      animations: 'disabled',
      caret: 'hide',
    },
  },
});
