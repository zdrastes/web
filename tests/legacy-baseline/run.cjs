const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { createServer } = require('node:http');
const { once } = require('node:events');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { gzipSync, gunzipSync } = require('node:zlib');
const fixture = require('./fixtures.cjs');

const root = path.resolve(__dirname, '../..');
const reference = path.join(__dirname, 'reference');
const mode = process.argv[2] || 'verify';
assert(['capture', 'verify', 'replay', 'probe'].includes(mode), 'Expected capture, verify, replay, or probe');
const playwrightPath = process.env.BASELINE_PLAYWRIGHT || 'playwright';
const { chromium } = require(playwrightPath);
const playwrightVersion = require(path.join(path.dirname(require.resolve(playwrightPath)), 'package.json')).version;
assert.equal(playwrightVersion, '1.65.1');
const sizes = [[1440, 900], [1920, 1080], [1366, 768], [1280, 800], [1024, 768], [768, 1024], [390, 844]];
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const hash = body => createHash('sha256').update(body).digest('hex');
const assets = new Map([
  ['/', 'app/static/index.html'], ['/l2-report.html', 'app/static/index.html'],
  ['/portal/', 'docs/index.html'], ['/portal/tasks.html', 'docs/tasks.html'],
  ['/portal/employee.html', 'docs/employee.html'],
  ['/css/supporthub.css', 'docs/css/supporthub.css'],
  ['/css/dashboard.css', 'app/static/css/dashboard.css'],
  ...['portal.css', 'portal-signin.css', 'supporthub.css'].map(name => ['/portal/css/' + name, 'docs/css/' + name]),
  ...['dashboard-app.js', 'dashboard-core.js', 'dashboard-import.js', 'vendor/jszip.js'].map(name => ['/js/' + name, 'app/static/js/' + name]),
  ...['portal-session.js', 'portal-profile.js', 'portal-tasks.js', 'employee-workspace.js', 'task-assignments.js']
    .map(name => ['/portal/js/' + name, 'docs/js/' + name]),
]);
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript' };
const paths = [...new Set(assets.values())].sort();
const sessionFaults = [];

async function sourceManifest() {
  const scope = git('ls-files', '-z', '--cached', '--others', '--exclude-standard')
    .split('\0').filter(name => name && !/^(docs\/migration\/|tests\/legacy-baseline\/)/.test(name) && name !== 'debug.log');
  const files = {};
  for (const name of [...new Set(scope)].sort()) {
    try { files[name] = hash(await fs.readFile(path.join(root, name))); }
    catch (error) {
      if (error.code !== 'ENOENT') throw error;
      files[name] = null;
    }
  }
  return { branch: git('branch', '--show-current'), head: git('rev-parse', 'HEAD'), files };
}

async function open(browser, sources, viewport, role, scenario) {
  const identity = fixture[role];
  const requests = [];
  const server = createServer((request, response) => {
    const url = new URL(request.url, 'http://127.0.0.1');
    const name = url.pathname;
    const method = request.method;
    const route = {
      fulfill({ status = 200, json, headers = {}, body, contentType }) {
        if (json !== undefined) {
          body = JSON.stringify(json);
          contentType = 'application/json; charset=utf-8';
        }
        response.writeHead(status, contentType ? { ...headers, 'content-type': contentType } : headers);
        response.end(body);
      },
    };
    const redirect = () => route.fulfill({ status: 303, headers: { location: '/' } });
    if (name.startsWith('/api/') || name === '/portal/api/tasks' || name.startsWith('/auth/')) {
      requests.push(method + ' ' + name + url.search);
    }
    if (name === '/portal/analytics.html' || (['/portal/', '/portal/tasks.html', '/portal/employee.html'].includes(name) && !identity.username)) {
      return redirect();
    }
    if (name === '/api/me') return route.fulfill({ json: identity });
    if (name === '/portal/api/tasks') {
      if (scenario === 'tasks-error') return route.fulfill({ status: 503, json: { detail: 'Синтетическая ошибка' } });
      if (scenario === 'tasks-empty') return route.fulfill({ json: { tasks: [] } });
      const personal = url.searchParams.get('personal') !== 'false';
      return route.fulfill({ json: { tasks: fixture.tasks.filter(task => !personal || task.executor === identity.username) } });
    }
    if (name === '/api/data' && scenario === 'analytics-empty') return route.fulfill({ json: { data: { weeks: [], products: [] } } });
    if (name === '/api/data' && scenario === 'analytics-error') return route.fulfill({ status: 503, json: { detail: 'Синтетическая ошибка' } });
    if (name === '/api/data' && scenario === 'analytics-stale') return route.fulfill({ json: { ...fixture.responses[name], stale: true } });
    if (name === '/api/settings' && scenario === 'analytics-settings-loading') return;
    if (fixture.responses[name] && method === 'GET') return route.fulfill({ json: fixture.responses[name] });
    if (assets.has(name) && method === 'GET') {
      const source = assets.get(name);
      return route.fulfill({ body: sources.get(source), contentType: mime[path.extname(source)] + '; charset=utf-8' });
    }
    if (name === '/favicon.ico') return route.fulfill({ status: 204 });
    sessionFaults.push(method + ' ' + url.pathname);
    return route.fulfill({ status: 404 });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  const context = await browser.newContext({
    viewport: { width: viewport[0], height: viewport[1] },
    deviceScaleFactor: 1, locale: 'ru-RU', timezoneId: 'Europe/Moscow',
    reducedMotion: 'reduce', colorScheme: 'light', serviceWorkers: 'block',
  });
  context.on('close', () => {
    server.close();
    server.closeAllConnections();
  });
  await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  const page = await context.newPage();
  page.setDefaultTimeout(7500);
  await page.clock.setFixedTime(new Date(fixture.now));
  page.on('pageerror', error => sessionFaults.push(error.message));
  return { page, context, requests, origin };
}

const scenarios = [
  ['home', '/portal/', 'viewer', async page => {
    assert.equal(await page.locator('.tile').count(), 3);
    assert.deepEqual(await page.locator('.tile').evaluateAll(nodes => nodes.map(node => new URL(node.href).pathname)),
      ['/portal/analytics.html', '/portal/tasks.html', '/portal/employee.html']);
  }],
  ['tasks-project', '/portal/tasks.html', 'admin', async (page, requests) => {
    await page.locator('#reason-list tr').first().waitFor();
    assert.equal(await page.locator('#task-total').textContent(), '25');
    assert.equal(await page.locator('#reason-list tr').count(), 20);
    assert(requests.includes('GET /portal/api/tasks?personal=false'));
  }],
  ['tasks-today', '/portal/tasks.html?view=today', 'viewer', async (page, requests) => {
    await page.getByRole('button', { name: 'Перенести', exact: true }).first().waitFor();
    assert.equal(await page.locator('#task-total').textContent(), '16');
    assert(requests.includes('GET /portal/api/tasks?personal=true'));
  }],
  ['tasks-team', '/portal/tasks.html?view=team', 'viewer', async page => {
    await page.locator('#reason-list tr').first().waitFor();
    assert.equal(await page.locator('#task-total').textContent(), '23');
  }],
  ['employee', '/portal/employee.html', 'viewer', async page => {
    await page.locator('#welcome-title').filter({ hasText: /Сегодня/ }).waitFor();
    await page.locator('#week-label').filter({ hasText: /\d/ }).waitFor();
  }],
  ['analytics', '/', 'viewer', async page => {
    await page.getByText('Тестовый продукт', {exact: true}).first().waitFor({ state: 'attached' });
    assert.equal(await page.locator('#ld-settings').isVisible(), false);
  }],
  ['login', '/', 'anonymous', async page => {
    await page.getByRole('link', {name: 'Войти через SSO'}).waitFor();
    assert.equal(await page.getByRole('link', {name: 'Войти через SSO'}).getAttribute('href'), '/auth/login');
  }],
];

const extras = [
  ['tasks-filter', '/portal/tasks.html', 'viewer', async page => {
    await page.locator('#reason-list tr').first().waitFor();
    await page.locator('[data-column-filter="tag"]').click();
    await page.locator('#task-picker[open]').waitFor();
  }],
  ['tasks-move', '/portal/tasks.html?view=today', 'viewer', async page => {
    await page.getByRole('button', { name: 'Перенести', exact: true }).first().click();
    await page.locator('#move-task-dialog[open]').waitFor();
  }],
  ['tasks-empty', '/portal/tasks.html', 'viewer', async page => {
    await page.locator('#reason-empty').filter({ hasText: /\S/ }).waitFor();
  }],
  ['tasks-error', '/portal/tasks.html', 'viewer', async page => {
    await page.getByText('Не удалось загрузить задачи WB Tracker.').waitFor();
  }],
  ['analytics-empty', '/', 'viewer', async page => {
    await page.getByText(/Пока нет данных: назначьте метки/).waitFor();
  }],
  ['analytics-error', '/', 'viewer', async page => {
    await page.getByText(/Данные недоступны.*показаны сохранённые значения/).waitFor();
  }],
  ['analytics-stale', '/', 'viewer', async page => {
    await page.getByText(/Последняя синхронизация завершилась с ошибкой/).waitFor();
  }],
  ['analytics-settings', '/', 'admin', async page => {
    await page.locator('#ld-settings').click();
    await page.locator('#ld-settings-panel input').filter({ visible: true }).first().waitFor();
    await page.getByText('Загрузка…', { exact: true }).waitFor({ state: 'hidden' });
    assert.equal(await page.getByText(/Не удалось загрузить настройки/).count(), 0);
  }],
  ['analytics-settings-loading', '/', 'admin', async page => {
    await page.locator('#ld-settings').click();
    await page.getByText('Загрузка…', { exact: true }).waitFor();
  }],
  ['employee-notices', '/portal/employee.html', 'viewer', async page => {
    await page.locator('#week-label').filter({ hasText: /\d/ }).waitFor();
    await page.locator('#bell').click();
    await page.locator('#notice-panel').waitFor();
  }],
  ['employee-shift-dialog', '/portal/employee.html', 'viewer', async page => {
    await page.locator('.shift-edit').first().click();
    await page.locator('#editor[open]').waitFor();
  }],
];

async function screenshot(page, fullPage) {
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  return page.screenshot({ animations: 'disabled', caret: 'hide', fullPage });
}

async function functional(browser, sources, output) {
  let session = await open(browser, sources, sizes[0], 'anonymous', 'redirect');
  await session.page.goto(session.origin + '/portal/employee.html');
  assert.equal(session.page.url(), session.origin + '/');
  await session.context.close();

  session = await open(browser, sources, sizes[0], 'viewer', 'tasks');
  const taskPage = session.page;
  await taskPage.goto(session.origin + '/portal/tasks.html');
  await taskPage.getByRole('button', { name: 'Следующая страница' }).click();
  assert.equal(await taskPage.locator('#reason-list tr').count(), 3);
  await taskPage.locator('[data-column-filter="tag"]').click();
  await taskPage.getByRole('button', { name: 'Проверка', exact: true }).click();
  assert.equal(await taskPage.locator('#reason-list tr').count(), 12);
  await taskPage.locator('#reset-filters').click();
  assert.equal(await taskPage.locator('#reason-list tr').count(), 20);
  await taskPage.goto(session.origin + '/portal/tasks.html?view=today');
  const first = taskPage.locator('#reason-list tr').first();
  await first.getByRole('button', { name: 'Перенести', exact: true }).click();
  await taskPage.locator('#move-task-date').fill('2026-12-04');
  await taskPage.locator('#move-task-form button[type=submit]').click();
  await taskPage.getByText('Перенесено на 04.12.2026').waitFor();
  await taskPage.reload();
  await taskPage.getByText('Перенесено на 04.12.2026').waitFor();
  await session.context.close();

  session = await open(browser, sources, sizes[0], 'viewer', 'employee');
  await session.page.goto(session.origin + '/portal/employee.html');
  await session.page.locator('.shift-edit').first().click();
  await session.page.locator('#editor select[name="type"]').selectOption('early');
  await session.page.locator('#editor button[type="submit"]').click();
  await session.page.getByText('Смена сохранена.', { exact: true }).waitFor();
  await session.page.reload();
  await session.page.locator('.shift-edit').first().getByText('Утренняя', { exact: true }).waitFor();
  await session.context.close();

  session = await open(browser, sources, sizes[0], 'viewer', 'export');
  await session.page.goto(session.origin);
  await session.page.getByText('Тестовый продукт', { exact: true }).first().waitFor({ state: 'attached' });
  const downloadPromise = session.page.waitForEvent('download');
  await session.page.locator('#ld-download').click();
  const download = await downloadPromise;
  assert.equal(download.suggestedFilename(), 'Аналитика_L2.html');
  const htmlPath = path.join(output, 'export.html');
  await download.saveAs(htmlPath);
  await session.context.close();
  const offline = await browser.newContext({ offline: true, viewport: { width: 1440, height: 900 } });
  const page = await offline.newPage();
  await page.goto(pathToFileURL(htmlPath).href);
  await page.getByText('Тестовый продукт', { exact: true }).first().waitFor({ state: 'attached' });
  assert.equal(await page.locator('#ld-login').isVisible(), false);
  await offline.close();
  return ['anonymous-redirect', 'personal-pagination-filter-reset', 'move-then-reload', 'shift-then-reload', 'offline-html-export'];
}

async function main() {
  let manifest = await sourceManifest();
  const configuredOutput = process.env.BASELINE_OUTPUT_DIR;
  const output = configuredOutput
    ? path.resolve(configuredOutput)
    : await fs.mkdtemp(path.join(os.tmpdir(), 'supporthub-baseline-'));
  if (configuredOutput) await fs.mkdir(output, { recursive: true });
  process.chdir(output);
  let expected;
  if (mode === 'capture') {
    await assert.rejects(fs.access(reference), { code: 'ENOENT' }, 'A reference already exists');
  } else {
    expected = JSON.parse(await fs.readFile(path.join(reference, 'manifest.json'), 'utf8'));
    if (mode === 'replay') manifest = expected.source;
    else assert.deepEqual(manifest, expected.source, 'Current source differs from the frozen baseline');
  }
  const sourceArchive = path.join(reference, 'frontend-sources.json.gz');
  const archived = mode === 'capture' ? null : await fs.readFile(sourceArchive);
  if (expected) assert.equal(hash(archived), expected.frontendArchiveSha256);
  const frozen = mode === 'replay' ? JSON.parse(gunzipSync(archived)) : null;
  const sources = new Map(await Promise.all(paths.map(async name => {
    const body = frozen ? Buffer.from(frozen[name], 'base64') : await fs.readFile(path.join(root, name));
    assert.equal(hash(body), manifest.files[name], name);
    return [name, body];
  })));
  const browser = await chromium.launch();
  try {
    const environment = { platform: process.platform, os: os.release(), node: process.version,
      playwright: playwrightVersion, chromium: browser.version(), date: fixture.now,
      timezone: 'Europe/Moscow', locale: 'ru-RU', externalNetwork: 'blocked; system font fallback' };
    if (expected) assert.deepEqual(environment, expected.environment);
    const images = {};
    for (const viewport of mode === 'probe' ? [sizes[0]] : sizes) {
      const cases = mode === 'probe' ? [scenarios[0]] : [
        ...scenarios, ...(viewport === sizes[0] || viewport === sizes.at(-1) ? extras : []),
      ];
      for (const [name, url, role, ready] of cases) {
        const { page, context, requests, origin } = await open(browser, sources, viewport, role, name);
        try {
          await page.goto(origin + url);
          await ready(page, requests);
          if (mode === 'probe') await page.locator('.tile').first().evaluate(element => { element.style.background = '#ff00ff'; });
          const png = await screenshot(page, scenarios.some(([scenarioName]) => scenarioName === name) && name !== 'login');
          const filename = name + '-' + viewport.join('x') + '.png';
          images[filename] = hash(png);
          if (mode === 'capture') await fs.writeFile(path.join(output, filename), png);
          if (expected) {
            assert.equal(hash(await fs.readFile(path.join(reference, filename))), expected.images[filename], 'Reference PNG changed: ' + filename);
            if (images[filename] !== expected.images[filename]) {
              await fs.writeFile(path.join(output, filename), png);
              throw new Error('Visual difference: ' + filename + ' · actual: ' + output);
            }
          }
        } finally { await context.close(); }
      }
    }
    assert.notEqual(mode, 'probe', 'Probe failed to detect a visual difference');
    const checks = await functional(browser, sources, output);
    assert.deepEqual(sessionFaults, [], 'Unexpected requests or browser errors');
    const archive = archived || gzipSync(JSON.stringify(Object.fromEntries(
      [...sources].map(([name, body]) => [name, body.toString('base64')]))));
    const record = { source: manifest, environment, fixtureSha256: hash(await fs.readFile(path.join(__dirname, 'fixtures.cjs'))),
      frontendArchiveSha256: hash(archive), images, checks };
    if (mode === 'capture') {
      await fs.mkdir(reference);
      for (const filename of Object.keys(images)) await fs.copyFile(path.join(output, filename), path.join(reference, filename));
      await fs.copyFile(path.join(output, 'export.html'), path.join(reference, 'example-export.html'));
      await fs.writeFile(sourceArchive, archive);
      await fs.writeFile(path.join(reference, 'manifest.json'), JSON.stringify(record, null, 2) + '\n');
    }
    if (expected) assert.deepEqual(record, expected);
    console.log(JSON.stringify({ mode, screenshots: Object.keys(images).length, checks, environment }, null, 2));
  } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
