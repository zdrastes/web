import { expect, test } from '@playwright/test';
import { preview, type PreviewServer } from 'vite';

const fastApiOrigin = process.env.FOUNDATION_TEST_ORIGIN;
let origin: string;
let localPreview: PreviewServer | undefined;

test.beforeAll(async () => {
  if (fastApiOrigin) {
    origin = fastApiOrigin;
    return;
  }
  localPreview = await preview({ preview: { host: '127.0.0.1', port: 0 } });
  const address = localPreview.httpServer.address();
  if (!address || typeof address === 'string')
    throw new Error('Vite preview has no TCP address');
  origin = 'http://127.0.0.1:' + address.port;
});

test.afterAll(async () => {
  await localPreview?.close();
});

test('the compiled probe resolves the opt-in route and updates Pinia state', async ({
  page,
}) => {
  await page.goto(new URL('/__foundation/', origin).href);
  await expect(
    page.getByRole('heading', { name: 'SupportHub Foundation' }),
  ).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Готово к проверке');
  const action = page.getByRole('button', { name: 'Проверить состояние' });
  await action.click();
  await expect(action).toBeDisabled();
  await expect(page.getByRole('status')).toHaveText('Состояние обновлено');
  await page.reload();
  await expect(action).toBeEnabled();
});

test('FastAPI reserves the probe mount and keeps HTTP 404 responses', async ({
  request,
}) => {
  test.skip(!fastApiOrigin, 'Requires the opt-in FastAPI preview');
  for (const path of [
    '/__foundation/missing',
    '/__foundation/assets/missing.js',
    '/api/missing',
  ]) {
    expect((await request.get(new URL(path, origin).href)).status()).toBe(404);
  }
  const health = await request.get(new URL('/healthz', origin).href);
  expect(await health.json()).toEqual({ status: 'ok' });
  const portal = await request.get(new URL('/portal/', origin).href, {
    maxRedirects: 0,
  });
  expect(portal.status()).toBe(303);
  expect(portal.headers().location).toBe('/');
});
