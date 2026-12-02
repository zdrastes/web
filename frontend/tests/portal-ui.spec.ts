// @vitest-environment jsdom

import { createApp, h, type Component } from 'vue';
import { afterEach, expect, test } from 'vitest';
import PortalFrame from '../src/shared/ui/portal/PortalFrame.vue';
import PortalHeader from '../src/shared/ui/portal/PortalHeader.vue';
import PortalSectionCard from '../src/shared/ui/portal/PortalSectionCard.vue';

let cleanup: (() => void) | undefined;

function render(
  component: Component,
  props: Record<string, string> = {},
  slots: Record<string, () => ReturnType<typeof h>> = {},
) {
  const root = document.createElement('div');
  const app = createApp({ render: () => h(component, props, slots) });
  app.mount(root);
  cleanup = () => app.unmount();
  return root;
}

afterEach(() => cleanup?.());

test('frame exposes both slots and keeps the main landmark', () => {
  const frame = render(
    PortalFrame,
    {},
    {
      header: () => h('header', 'Шапка'),
      default: () => h('p', 'Содержимое'),
    },
  );
  expect(frame.querySelector('header')?.textContent).toBe('Шапка');
  expect(frame.querySelector('main')?.textContent).toBe('Содержимое');
});

test('header preserves the native home link and its accessible label', () => {
  const header = render(PortalHeader, {
    homeHref: '/portal/',
    title: 'Главная',
    subtitle: 'Рабочий портал',
  });
  expect(header.querySelector('a')?.getAttribute('href')).toBe('/portal/');
  expect(header.querySelector('a')?.getAttribute('aria-label')).toBe(
    'SupportHub — главная',
  );
  expect(header.textContent).toContain('Рабочий портал');
});

test.each([
  ['analytics', '/portal/analytics.html', 4],
  ['tasks', '/portal/tasks.html', 1],
  ['employee', '/portal/employee.html', 1],
] as const)(
  'card variant %s preserves its native link and decorative marks',
  (variant, href, marks) => {
    const card = render(PortalSectionCard, {
      href,
      variant,
      title: 'Раздел',
      description: 'Описание',
      action: 'Открыть',
    });
    expect(card.querySelector('a')?.getAttribute('href')).toBe(href);
    expect(card.querySelector('a')?.getAttribute('data-portal-section')).toBe(
      variant,
    );
    expect(card.querySelector('h2')?.textContent).toBe('Раздел');
    expect(card.querySelector('.art')?.getAttribute('aria-hidden')).toBe(
      'true',
    );
    expect(card.querySelectorAll('.art > span')).toHaveLength(marks);
    expect(card.querySelector('.arrow')?.getAttribute('aria-hidden')).toBe(
      'true',
    );
  },
);
