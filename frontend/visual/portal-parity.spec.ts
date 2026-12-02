import { expect, test } from '@playwright/test';
import { preview, type PreviewServer } from 'vite';
import {
  assertLegacyProfile,
  expectLegacyHomeScreenshot,
  legacyHomeViewports,
} from './legacy-home';
let storybook: PreviewServer;
let origin: string;

test.beforeAll(async ({ browser }, testInfo) => {
  await assertLegacyProfile(browser, testInfo);
  storybook = await preview({
    configFile: false,
    base: '/',
    appType: 'mpa',
    build: { outDir: 'storybook-static' },
    preview: { host: '127.0.0.1', port: 0 },
  });
  const address = storybook.httpServer.address();
  if (!address || typeof address === 'string')
    throw new Error('Storybook preview has no TCP address');
  origin = 'http://127.0.0.1:' + address.port;
});

test('a real pointer activates the hover effect and reduced motion removes the shift', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(
    origin + '/iframe.html?id=ui-portal-section-card--hover&viewMode=story',
  );
  const card = page.getByRole('link');
  await expect(card).toHaveCSS('box-shadow', 'none');
  await expect(card).toHaveCSS('transform', 'none');
  await card.hover();
  await expect(card).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, -4)');
  await expect(card).not.toHaveCSS('box-shadow', 'none');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(card).toHaveCSS('transform', 'none');
  await expect(card).not.toHaveCSS('box-shadow', 'none');
});

test.afterAll(async () => {
  await storybook?.close();
});

for (const [width, height] of legacyHomeViewports) {
  test(
    'portal matches the legacy PNG at ' + width + '×' + height,
    async ({ page }) => {
      await expectLegacyHomeScreenshot(
        page,
        origin +
          '/iframe.html?id=layout-portal-home--legacy-parity&viewMode=story',
        width,
        height,
      );
    },
  );
}

test('focus follows the original link order and portal styles stay within their root', async ({
  page,
}) => {
  await page.goto(
    origin + '/iframe.html?id=layout-portal-home--legacy-parity&viewMode=story',
  );
  const links = page.locator('.frame a');
  await expect(links).toHaveCount(4);
  for (const [index, href] of [
    '/portal/',
    '/portal/analytics.html',
    '/portal/tasks.html',
    '/portal/employee.html',
  ].entries()) {
    await page.keyboard.press('Tab');
    await expect(links.nth(index)).toBeFocused();
    await expect(links.nth(index)).toHaveAttribute('href', href);
    await expect(links.nth(index)).toHaveCSS('outline-style', 'solid');
  }
  const outside = await page.evaluate(() => {
    const link = document.createElement('a');
    link.className = 'tile analytics';
    document.body.append(link);
    const style = getComputedStyle(link);
    return {
      display: style.display,
      cardRadius: style.getPropertyValue('--portal-card-radius').trim(),
    };
  });
  expect(outside).toEqual({ display: 'inline', cardRadius: '' });
});

test('the grid and brand caption keep their distinct legacy breakpoints', async ({
  page,
}) => {
  await page.goto(
    origin + '/iframe.html?id=layout-portal-home--legacy-parity&viewMode=story',
  );
  const tasks = page.locator('[data-portal-section="tasks"]');
  const employee = page.locator('[data-portal-section="employee"]');
  const caption = page.locator('.brand .caption');
  await page.setViewportSize({ width: 681, height: 900 });
  await expect(tasks).toHaveCSS('grid-row-start', '2');
  await expect(employee).toHaveCSS('grid-column-start', '2');
  await page.setViewportSize({ width: 680, height: 900 });
  await expect(tasks).toHaveCSS('grid-row-start', 'auto');
  await expect(employee).toHaveCSS('grid-column-start', 'auto');
  await page.setViewportSize({ width: 651, height: 900 });
  await expect(caption).toHaveCSS('flex-direction', 'row');
  await page.setViewportSize({ width: 650, height: 900 });
  await expect(caption).toHaveCSS('flex-direction', 'column');
});
