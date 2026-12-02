import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import type { AxeResults } from 'axe-core';

const require = createRequire(import.meta.url);
const storybookRequire = createRequire(
  require.resolve('@storybook/addon-a11y'),
);

export async function inspectPage(page: Page) {
  const metrics = await page.evaluate(() => {
    const navigation = performance.getEntriesByType(
      'navigation',
    )[0] as PerformanceNavigationTiming;
    const resources = performance.getEntriesByType(
      'resource',
    ) as PerformanceResourceTiming[];
    const assets = (ext: string) =>
      resources.filter((entry) => new URL(entry.name).pathname.endsWith(ext));
    const totals = (entries: PerformanceResourceTiming[]) => ({
      requests: entries.length,
      bytes: entries.reduce((sum, entry) => sum + entry.encodedBodySize, 0),
    });
    return {
      htmlBytes: navigation.encodedBodySize,
      domContentLoadedMs: Math.round(navigation.domContentLoadedEventEnd),
      readyMs: Math.round(globalThis.performance.now()),
      js: totals(assets('.js')),
      css: totals(assets('.css')),
      png: totals(assets('.png')),
    };
  });

  const axeSource = await readFile(
    storybookRequire.resolve('axe-core/axe.min.js'),
    'utf8',
  );
  await page.evaluate(axeSource);
  const results = await page.evaluate(async () => {
    const { axe } = window as unknown as {
      axe: { run(options: object): Promise<AxeResults> };
    };
    return axe.run({
      runOnly: {
        type: 'tag',
        values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'],
      },
    });
  });

  return {
    performance: metrics,
    accessibility: results.violations.map(({ id, impact, nodes }) => ({
      id,
      impact,
      nodes: nodes.map(({ target, failureSummary }) => ({
        target,
        failureSummary,
      })),
    })),
  };
}
