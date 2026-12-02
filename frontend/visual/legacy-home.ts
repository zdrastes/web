import {
  expect,
  type Browser,
  type Page,
  type TestInfo,
} from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

export const legacyHomeViewports = [
  [1440, 900],
  [1920, 1080],
  [1366, 768],
  [1280, 800],
  [1024, 768],
  [768, 1024],
  [390, 844],
];

const manifestPath = new URL(
  '../../tests/legacy-baseline/reference/manifest.json',
  import.meta.url,
);
const digest = (contents: Buffer) =>
  createHash('sha256').update(contents).digest('hex');

async function baseline() {
  const contents = await readFile(manifestPath, 'utf8');
  return JSON.parse(contents) as {
    environment: { chromium: string; date: string };
    images: Record<string, string>;
  };
}

export async function assertLegacyProfile(
  browser: Browser,
  testInfo: TestInfo,
) {
  expect(testInfo.config.updateSnapshots).toBe('none');
  expect(browser.version()).toBe((await baseline()).environment.chromium);
}

export async function expectLegacyHomeScreenshot(
  page: Page,
  url: string,
  width: number,
  height: number,
) {
  const manifest = await baseline();
  const name = 'home-' + width + 'x' + height + '.png';
  await page.setViewportSize({ width, height });
  await page.clock.setFixedTime(new Date(manifest.environment.date));
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === new URL(url).origin
      ? route.continue()
      : route.abort(),
  );
  const response = await page.goto(url);
  expect(response?.ok()).toBe(true);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Рабочий портал L2' }),
  ).toBeVisible();
  await page.getByRole('img', { name: 'SupportHub' }).evaluate(async (logo) => {
    await document.fonts.ready;
    const source = /^url\("(.*)"\)$/.exec(
      getComputedStyle(logo).backgroundImage,
    );
    if (!source) throw new Error('Logo background is missing');
    const image = new Image();
    image.src = source[1];
    await image.decode();
  });
  await expectLegacyPng(page, name);
}

export async function expectLegacyPng(
  page: Page,
  name: string,
  fullPage = true,
) {
  const manifest = await baseline();
  const reference = await readFile(new URL(name, manifestPath));
  expect(digest(reference)).toBe(manifest.images[name]);
  await expect(page).toHaveScreenshot(name, { fullPage });
  const captured = await page.screenshot({
    fullPage,
    animations: 'disabled',
    caret: 'hide',
  });
  expect(digest(captured)).toBe(manifest.images[name]);
}
