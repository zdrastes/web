import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'vite';
import {
  assertLegacyProfile,
  expectLegacyHomeScreenshot,
  expectLegacyPng,
  legacyHomeViewports,
} from '../visual/legacy-home';
import { createRequire } from 'node:module';
import { inspectPage } from './hardening';

const require = createRequire(import.meta.url);
const fixture = require('../../tests/legacy-baseline/fixtures.cjs');

type TestServer = { origin: string; cookie: { name: string; value: string } };
const root = fileURLToPath(new URL('../..', import.meta.url));
const children: ChildProcess[] = [];
let temp: string | undefined;
let pilot: TestServer;

async function startBackend(
  database: string,
  dist: string,
): Promise<TestServer> {
  const child = spawn(
    process.env.PILOT_PYTHON ?? 'python',
    ['-B', '-u', 'tests/serve_portal_pilot.py', database, dist],
    {
      cwd: root,
      env: {
        ...process.env,
        PYTHONPATH: [root, process.env.PYTHONPATH]
          .filter(Boolean)
          .join(delimiter),
      },
      stdio: ['ignore', 'pipe', 'inherit'],
      windowsHide: true,
    },
  );
  children.push(child);
  const lines = createInterface({ input: child.stdout });
  const [line] = await Promise.race([
    once(lines, 'line'),
    once(child, 'exit').then(() => {
      throw new Error('FastAPI test server exited before startup');
    }),
  ]);
  lines.close();
  const server = JSON.parse(line) as TestServer;
  await expect
    .poll(async () => {
      try {
        return (await fetch(server.origin + '/healthz')).status;
      } catch {
        return 0;
      }
    })
    .toBe(200);
  return server;
}

test.beforeAll(async ({ browser }, testInfo) => {
  await assertLegacyProfile(browser, testInfo);
  temp = await mkdtemp(join(tmpdir(), 'supporthub-pilot-'));
  const database = join(temp, 'pilot.sqlite');
  const dist = join(temp, 'dist-pilot');
  await build({
    configFile: join(root, 'frontend', 'vite.pilot.config.ts'),
    build: { outDir: dist },
  });
  await build({
    configFile: join(root, 'frontend', 'vite.offline.config.ts'),
    build: { outDir: join(dist, 'offline') },
  });
  pilot = await startBackend(database, dist);
});

test.afterAll(async () => {
  await Promise.all(
    children.map(async (child) => {
      if (child.exitCode !== null || child.signalCode !== null || !child.pid)
        return;
      const closed = once(child, 'exit');
      child.kill();
      await closed;
    }),
  );
  if (temp && dirname(resolve(temp)) === resolve(tmpdir()))
    await rm(temp, { recursive: true, force: true });
});

async function login(context: BrowserContext) {
  await context.addCookies([
    { ...pilot.cookie, url: pilot.origin, httpOnly: true, sameSite: 'Lax' },
  ]);
}

const taskViews = [
  { view: 'project', count: '25', role: 'admin' },
  { view: 'today', count: '16', role: 'viewer' },
  { view: 'team', count: '23', role: 'viewer' },
] as const;

async function mockTasks(
  page: Page,
  role: 'admin' | 'viewer',
  state = 'data',
  origin = pilot.origin,
  freezeClock = true,
) {
  if (freezeClock) await page.clock.setFixedTime(new Date(fixture.now));
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/api/me')
      return route.fulfill({ json: fixture[role] });
    if (url.pathname !== '/portal/api/tasks') return route.continue();
    expect(url.searchParams.get('personal')).toBe(
      role === 'admin' ? 'false' : 'true',
    );
    if (state === 'error')
      return route.fulfill({
        status: 503,
        json: { detail: 'Синтетическая ошибка' },
      });
    const tasks = fixture.tasks as { executor: string }[];
    return route.fulfill({
      json: {
        tasks:
          state === 'empty'
            ? []
            : role === 'admin'
              ? tasks
              : tasks.filter(
                  ({ executor }) => executor === fixture.viewer.username,
                ),
      },
    });
  });
}

for (const { view, count, role } of taskViews) {
  for (const [width, height] of legacyHomeViewports) {
    test(
      'Vue tasks ' + view + ' matches baseline at ' + width + '×' + height,
      async ({ page, context }) => {
        await login(context);
        await page.setViewportSize({ width, height });
        await mockTasks(page, role);
        await page.goto(pilot.origin + '/portal/tasks.html?view=' + view);
        await expect(page.locator('#app #tasks-heading')).toBeVisible();
        await expect(page.locator('#task-total')).toHaveText(count);
        await expectLegacyPng(
          page,
          'tasks-' + view + '-' + width + 'x' + height + '.png',
        );
      },
    );
  }
}

test('Vue tasks handle pagination, filter, sorting and saved daily edits', async ({
  page,
  context,
}) => {
  await login(context);
  await mockTasks(page, 'viewer');
  await page.goto(pilot.origin + '/portal/tasks.html');
  await page.getByRole('button', { name: 'Следующая страница' }).click();
  await expect(page.locator('#reason-list tr')).toHaveCount(3);
  await page.locator('[data-column-filter="tag"]').click();
  await page.getByRole('button', { name: 'Проверка', exact: true }).click();
  await expect(page.locator('#reason-list tr')).toHaveCount(12);
  await page.locator('#reset-filters').click();
  await expect(page.locator('#reason-list tr')).toHaveCount(20);
  await page.locator('[data-sort="status"]').click();
  await expect(page.locator('thead th[aria-sort="descending"]')).toHaveCount(1);
  await page.locator('[data-task-view="team"]').click();
  await expect(page.locator('#task-total')).toHaveText('23');
  await page.locator('[data-task-view="today"]').click();
  await expect(page.locator('#task-total')).toHaveText('16');
  await expect(page).toHaveURL(pilot.origin + '/portal/tasks.html');
  await page.goto(pilot.origin + '/portal/tasks.html?view=today');
  await page
    .getByRole('button', { name: 'Перенести', exact: true })
    .first()
    .click();
  await page.locator('#move-task-date').fill('2026-12-04');
  await page.locator('#move-task-form button[type=submit]').click();
  await expect(page.getByText('Перенесено на 04.12.2026')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Перенесено на 04.12.2026')).toBeVisible();
  await page
    .locator('tr')
    .filter({ hasText: 'Перенесено на 04.12.2026' })
    .getByRole('button', { name: 'Изменить' })
    .click();
  await expect(page.getByText('Перенесено на 04.12.2026')).toHaveCount(0);
});

for (const state of ['filter', 'move', 'empty', 'error'] as const) {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ]) {
    test(
      'Vue tasks ' + state + ' matches baseline at ' + width + '×' + height,
      async ({ page, context }) => {
        await login(context);
        await page.setViewportSize({ width, height });
        await mockTasks(page, 'viewer', state);
        await page.goto(
          pilot.origin +
            '/portal/tasks.html' +
            (state === 'move' ? '?view=today' : ''),
        );
        if (state === 'filter') {
          await expect(page.locator('#reason-list tr').first()).toBeVisible();
          await page.locator('[data-column-filter="tag"]').click();
          await expect(page.locator('#task-picker[open]')).toBeVisible();
        } else if (state === 'move') {
          await page
            .getByRole('button', { name: 'Перенести', exact: true })
            .first()
            .click();
          await expect(page.locator('#move-task-dialog[open]')).toBeVisible();
        } else {
          await expect(page.locator('#reason-empty')).toHaveText(
            state === 'empty'
              ? 'Кэш WB Tracker пока пуст.'
              : 'Не удалось загрузить задачи WB Tracker.',
          );
        }
        await expectLegacyPng(
          page,
          'tasks-' + state + '-' + width + 'x' + height + '.png',
          false,
        );
      },
    );
  }
}

test('real tasks API keeps the existing account rights', async ({
  context,
}) => {
  await login(context);
  const tasks = await context.request.get(
    pilot.origin + '/portal/api/tasks?personal=true',
  );
  expect(await tasks.json()).toEqual({ tasks: [] });
  expect(
    (
      await context.request.get(
        pilot.origin + '/portal/api/tasks?personal=false',
      )
    ).status(),
  ).toBe(403);
});

type Role = 'admin' | 'viewer' | 'anonymous';

async function mockWorkspace(
  page: Page,
  role: Role,
  state = 'normal',
  origin = pilot.origin,
  freezeClock = true,
) {
  if (freezeClock) await page.clock.setFixedTime(new Date(fixture.now));
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/api/me')
      return route.fulfill({ json: fixture[role] });
    if (url.pathname === '/api/data') {
      if (state === 'empty')
        return route.fulfill({ json: { data: { weeks: [], products: [] } } });
      if (state === 'error')
        return route.fulfill({
          status: 503,
          json: { detail: 'Синтетическая ошибка' },
        });
      if (state === 'stale')
        return route.fulfill({
          json: { ...fixture.responses[url.pathname], stale: true },
        });
    }
    if (url.pathname === '/api/settings' && state === 'settings-loading') {
      await page.waitForEvent('close', { timeout: 0 });
      return;
    }
    if (fixture.responses[url.pathname])
      return route.fulfill({ json: fixture.responses[url.pathname] });
    return route.continue();
  });
}

test('versioned Vue assets are reused across navigations', async ({ page }) => {
  await login(page.context());
  const assets = () =>
    page.evaluate(() =>
      (performance.getEntriesByType('resource') as PerformanceResourceTiming[])
        .filter((entry) =>
          new URL(entry.name).pathname.startsWith('/portal/pilot-assets/'),
        )
        .map(({ transferSize, encodedBodySize }) => ({
          transferSize,
          encodedBodySize,
        })),
    );

  await page.goto(pilot.origin + '/portal/?visit=first');
  const cold = await assets();
  expect(cold.length).toBeGreaterThan(0);
  expect(cold.some(({ transferSize }) => transferSize > 0)).toBe(true);

  await page.goto(pilot.origin + '/portal/?visit=second');
  const warm = await assets();
  expect(warm).toHaveLength(cold.length);
  expect(
    warm.every(
      ({ transferSize, encodedBodySize }) =>
        transferSize === 0 && encodedBodySize > 0,
    ),
  ).toBe(true);
});

test('live analytics and employee pages run without classic controllers', async ({
  page,
}) => {
  await login(page.context());
  await mockWorkspace(page, 'viewer');
  const requested: string[] = [];
  await page.route(
    /\/(?:portal\/)?js\/(?:dashboard-[^/]+|employee-workspace|portal-session)\.js(?:\?.*)?$/,
    (route) => {
      requested.push(new URL(route.request().url()).pathname);
      return route.abort();
    },
  );

  await page.goto(pilot.origin + '/portal/employee.html');
  await expect(page.locator('#week-label')).toHaveText(/\d/);
  await page.locator('#next-week').click();
  await expect(page.locator('#this-week')).toBeEnabled();

  await page.goto(pilot.origin);
  await expect(
    page.getByText('Тестовый продукт', { exact: true }).first(),
  ).toBeVisible();
  expect(requested).toEqual([]);
});

test('hardening reports accessibility and cold navigation measurements', async ({
  browser,
}, testInfo) => {
  test.setTimeout(60_000);
  const cases = [
    { name: 'home', path: '/portal/' },
    { name: 'project', path: '/portal/tasks.html?view=project' },
    { name: 'today', path: '/portal/tasks.html?view=today' },
    { name: 'team', path: '/portal/tasks.html?view=team' },
    { name: 'analytics', path: '/' },
    { name: 'employee', path: '/portal/employee.html' },
    { name: 'login', path: '/' },
  ];
  const results = [];
  for (const { name, path } of cases) {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      locale: 'ru-RU',
    });
    try {
      if (name !== 'login') await login(context);
      const page = await context.newPage();
      if (path.startsWith('/portal/tasks.html'))
        await mockTasks(
          page,
          name === 'project' ? 'admin' : 'viewer',
          'data',
          pilot.origin,
          false,
        );
      else
        await mockWorkspace(
          page,
          name === 'login' ? 'anonymous' : 'viewer',
          'normal',
          pilot.origin,
          false,
        );
      await page.goto(pilot.origin + path);
      if (path.startsWith('/portal/tasks.html'))
        await expect(page.locator('#reason-list tr').first()).toBeVisible();
      if (name === 'employee')
        await expect(page.locator('#week-label')).toHaveText(/\d/);
      if (name === 'analytics')
        await expect(
          page.getByText('Тестовый продукт', { exact: true }).first(),
        ).toBeAttached();
      if (name === 'login')
        await expect(
          page.getByRole('link', { name: 'Войти через SSO' }),
        ).toBeVisible();
      if (name === 'home')
        await expect(
          page.getByRole('heading', { name: 'Рабочий портал L2' }),
        ).toBeVisible();
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      results.push({ name, ...(await inspectPage(page)) });
    } finally {
      await context.close();
    }
  }
  const report = testInfo.outputPath('hardening.json');
  await writeFile(report, JSON.stringify(results, null, 2));
  await testInfo.attach('hardening.json', {
    path: report,
    contentType: 'application/json',
  });
  for (const { name, accessibility } of results) {
    expect(
      accessibility.filter(({ id }) => id !== 'color-contrast'),
      name,
    ).toEqual([]);
  }
});

for (const name of ['analytics', 'login', 'employee'] as const) {
  for (const [width, height] of legacyHomeViewports) {
    test(
      'Vue ' + name + ' matches baseline at ' + width + '×' + height,
      async ({ page, context }) => {
        if (name !== 'login') await login(context);
        await page.setViewportSize({ width, height });
        await mockWorkspace(page, name === 'login' ? 'anonymous' : 'viewer');
        await page.goto(
          pilot.origin + (name === 'employee' ? '/portal/employee.html' : '/'),
        );
        if (name === 'employee') {
          await expect(page.locator('#app #week-label')).toHaveText(/\d/);
        } else {
          await expect(
            page.locator('#app #analytics-l2-dashboard'),
          ).toBeAttached();
          if (name === 'login')
            await expect(
              page.getByRole('link', { name: 'Войти через SSO' }),
            ).toHaveAttribute('href', '/auth/login');
          else {
            await expect(
              page.getByText('Тестовый продукт', { exact: true }).first(),
            ).toBeAttached();
            await expect(page.locator('#ld-settings')).toBeHidden();
          }
        }
        await expectLegacyPng(
          page,
          name + '-' + width + 'x' + height + '.png',
          name !== 'login',
        );
      },
    );
  }
}

for (const state of [
  'empty',
  'error',
  'stale',
  'settings',
  'settings-loading',
  'notices',
  'shift-dialog',
] as const) {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ]) {
    test(
      'Vue workspace ' + state + ' matches baseline at ' + width + '×' + height,
      async ({ page, context }) => {
        const employee = state === 'notices' || state === 'shift-dialog';
        await login(context);
        await page.setViewportSize({ width, height });
        await mockWorkspace(
          page,
          state.startsWith('settings') ? 'admin' : 'viewer',
          state,
        );
        await page.goto(
          pilot.origin + (employee ? '/portal/employee.html' : '/'),
        );
        if (state === 'notices') {
          await expect(page.locator('#week-label')).toHaveText(/\d/);
          await page.locator('#bell').click();
          await expect(page.locator('#notice-panel')).toBeVisible();
        } else if (state === 'shift-dialog') {
          await page.locator('.shift-edit').first().click();
          await expect(page.locator('#editor[open]')).toBeVisible();
        } else if (state === 'settings' || state === 'settings-loading') {
          await page.locator('#ld-settings').click();
          if (state === 'settings') {
            await expect(
              page
                .locator('#ld-settings-panel input')
                .filter({ visible: true })
                .first(),
            ).toBeVisible();
            await expect(
              page.getByText('Загрузка…', { exact: true }),
            ).toBeHidden();
          } else
            await expect(
              page.getByText('Загрузка…', { exact: true }),
            ).toBeVisible();
        } else {
          const messages = {
            empty: /Пока нет данных: назначьте метки/,
            error: /Данные недоступны.*показаны сохранённые значения/,
            stale: /Последняя синхронизация завершилась с ошибкой/,
          };
          await expect(page.getByText(messages[state])).toBeVisible();
        }
        const prefix = employee ? 'employee' : 'analytics';
        await expectLegacyPng(
          page,
          prefix + '-' + state + '-' + width + 'x' + height + '.png',
          false,
        );
      },
    );
  }
}

test('Vue analytics saves a project through the existing API', async ({
  page,
}) => {
  await login(page.context());
  await mockWorkspace(page, 'admin');
  const product = {
    name: 'Проект из Vue',
    namespace: 'test',
    project_code: 'VUE',
  };
  await page.route('**/api/products', async (route) => {
    expect(route.request().method()).toBe('POST');
    expect(route.request().postDataJSON()).toEqual(product);
    await route.fulfill({
      json: {
        products: [
          ...fixture.responses['/api/products'].products,
          { id: 2, ...product },
        ],
      },
    });
  });
  await page.goto(pilot.origin);
  await page.locator('#ld-settings').click();
  await page.locator('#ld-tab-products').click();
  await page.getByRole('button', { name: 'Добавить проект' }).click();
  await page.locator('#ld-product-name').fill(product.name);
  await page.locator('#ld-product-namespace').fill(product.namespace);
  await page.locator('#ld-product-code').fill(product.project_code);
  await page.locator('#ld-product-save').click();
  await expect(
    page.getByText('Проект сохранён', { exact: true }),
  ).toBeVisible();
  await expect(
    page
      .locator('#ld-products-nav')
      .getByRole('button', { name: product.name }),
  ).toHaveAttribute('aria-pressed', 'true');
});

test('employee changes and analytics offline export keep existing behavior', async ({
  browser,
  page,
  context,
}, testInfo) => {
  await login(context);
  await mockWorkspace(page, 'viewer');
  await page.goto(pilot.origin + '/portal/employee.html');
  await page.locator('.shift-edit').first().click();
  await page.locator('#editor select[name="type"]').selectOption('early');
  await page.locator('#editor button[type="submit"]').click();
  await expect(
    page.getByText('Смена сохранена.', { exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.locator('.shift-edit').first().getByText('Утренняя', { exact: true }),
  ).toBeVisible();
  await page.locator('#vacation-tab').click();
  await page.locator('#add-vacation').click();
  await page.locator('#editor input[name="start"]').fill('2026-12-03');
  await page.locator('#editor input[name="end"]').fill('2026-12-04');
  await page.locator('#editor button[type="submit"]').click();
  await expect(
    page.getByText('Отпуск сохранён.', { exact: true }),
  ).toBeVisible();
  await page.locator('#report-tab').click();
  await page.locator('#add-report').click();
  await page.locator('#editor input[name="title"]').fill('Тестовый отчёт');
  await page.locator('#editor button[type="submit"]').click();
  await expect(page.locator('#report-list')).toContainText('Тестовый отчёт');
  await page.reload();
  await page.locator('#report-tab').click();
  await expect(page.locator('#report-list')).toContainText('Тестовый отчёт');
  await page.goto(pilot.origin);
  await expect(
    page.getByText('Тестовый продукт', { exact: true }).first(),
  ).toBeAttached();
  await page.locator('#ld-week').selectOption({ index: 1 });
  await expect(page.locator('#ld-week')).toHaveValue('23.11–29.11');
  await page.locator('button[data-view="overview"]').first().click();
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(
    page.locator('button[data-view="overview"]').first(),
  ).toHaveAttribute('aria-pressed', 'true');
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#ld-download').click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('Аналитика_L2.html');
  const exported = testInfo.outputPath('analytics.html');
  await download.saveAs(exported);
  const offline = await browser.newContext({ offline: true });
  try {
    const exportedPage = await offline.newPage();
    const networkRequests: string[] = [];
    const pageErrors: string[] = [];
    exportedPage.on('pageerror', (error) => pageErrors.push(error.message));
    exportedPage.on('request', (request) => {
      if (/^https?:/.test(request.url())) networkRequests.push(request.url());
    });
    await exportedPage.goto(pathToFileURL(exported).href);
    await expect(
      exportedPage.getByText('Тестовый продукт', { exact: true }).first(),
    ).toBeAttached();
    await expect(exportedPage.locator('#ld-login')).toBeHidden();
    await expect(exportedPage.locator('#ld-download')).toBeHidden();
    await exportedPage.locator('#ld-week').selectOption({ index: 1 });
    await expect(exportedPage.locator('#ld-week')).toHaveValue('23.11–29.11');
    await exportedPage.locator('button[data-view="overview"]').first().click();
    await expect(exportedPage.locator('#overview-view')).toBeVisible();
    expect(pageErrors).toEqual([]);
    expect(networkRequests).toEqual([]);
  } finally {
    await offline.close();
  }
});

test('employee keeps its instruction when scripts are disabled', async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    await login(context);
    const page = await context.newPage();
    await page.goto(pilot.origin + '/portal/employee.html');
    const instruction = page.locator('noscript p');
    await expect(instruction).toBeVisible();
    expect(await instruction.textContent()).toBe(
      'Включите JavaScript, чтобы просмотреть графики.',
    );
  } finally {
    await context.close();
  }
});

for (const [width, height] of legacyHomeViewports) {
  test(
    'FastAPI serves the Vue pilot at ' + width + '×' + height,
    async ({ page, context }) => {
      await login(context);
      await expectLegacyHomeScreenshot(
        page,
        pilot.origin + '/portal/',
        width,
        height,
      );
      await expect(page.locator('#app .portal-theme')).toBeVisible();
    },
  );
}

test('anonymous sessions are redirected and the original links still navigate', async ({
  page,
  context,
  request,
}) => {
  const response = await request.get(pilot.origin + '/portal/', {
    maxRedirects: 0,
  });
  expect(response.status()).toBe(303);
  expect(response.headers().location).toBe('/');
  await login(context);
  await page.goto(pilot.origin + '/portal/?source=pilot');
  const links = page.locator('#app a');
  const hrefs = [
    '/portal/',
    '/portal/analytics.html',
    '/portal/tasks.html',
    '/portal/employee.html',
  ];
  await expect(links).toHaveCount(hrefs.length);
  for (const [index, href] of hrefs.entries()) {
    await page.keyboard.press('Tab');
    await expect(links.nth(index)).toBeFocused();
    await expect(links.nth(index)).toHaveAttribute('href', href);
  }
  await page.reload();
  await expect(page.locator('#app .portal-theme')).toBeVisible();
  await expect(page).toHaveURL(pilot.origin + '/portal/?source=pilot');
  await page.route('https://fonts.googleapis.com/**', (route) => route.abort());
  for (const [index, destination] of [
    '/',
    '/portal/tasks.html',
    '/portal/employee.html',
  ].entries()) {
    await links.nth(index + 1).click();
    await expect(page).toHaveURL(pilot.origin + destination);
    await page.goto(pilot.origin + '/portal/');
  }
});

test('removed legacy routes and unknown Vue resources return 404', async ({
  context,
}) => {
  await login(context);
  for (const path of [
    '/index.html',
    '/portal/css/portal.css',
    '/portal/js/portal-profile.js',
    '/portal/js/portal-tasks.js',
    '/portal/js/task-assignments.js',
    '/portal/pilot-assets/missing.js',
  ]) {
    expect((await context.request.get(pilot.origin + path)).status()).toBe(404);
  }
});
