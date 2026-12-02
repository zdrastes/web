import { expect, test } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useFoundationStore } from '../src/app/foundation-store';
import { foundationRoutes } from '../src/app/routes';

test('each diagnostic instance starts with independent state', () => {
  setActivePinia(createPinia());
  const first = useFoundationStore();
  first.confirm();
  expect(first.confirmed).toBe(true);

  setActivePinia(createPinia());
  expect(useFoundationStore().confirmed).toBe(false);
});

test('the diagnostic router has a single route and no catch-all', () => {
  expect(foundationRoutes.map(({ path }) => path)).toEqual(['/']);
});
