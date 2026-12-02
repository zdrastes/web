const now = '2026-12-02T09:00:00Z';
const viewer = {
  username: 'baseline.viewer', display_name: 'Тестовый сотрудник',
  is_admin: false, permissions: ['dashboard'],
};
const admin = {
  ...viewer, display_name: 'Тестовый администратор', is_admin: true,
  permissions: ['dashboard', 'sync', 'settings', 'period', 'sprints', 'users'],
};
const anonymous = { username: null, display_name: null, is_admin: false, permissions: [] };
const tasks = Array.from({ length: 25 }, (_, index) => {
  const id = 'TEST-' + (index + 1);
  return {
    id, cache_key: '1:' + id, title: 'Синтетическое обращение №' + (index + 1),
    status: ['Новая', 'В работе', 'Закрыта'][index % 3], open: index % 3 !== 2,
    labels: [index % 2 === 0 ? 'Проверка' : 'Маршрут'],
    created_at: '2026-11-' + String(28 - index).padStart(2, '0') + 'T09:00:00Z',
    executor: index < 23 ? viewer.username : 'baseline.other',
    executor_name: index < 23 ? viewer.display_name : 'Другой сотрудник',
  };
});
const data = {
  weeks: ['16.11–22.11', '23.11–29.11', '30.11–06.12'],
  products: [{
    id: 1, name: 'Тестовый продукт', counts: [8, 12, 10], rates: [1, 1, 1],
    groups: [{
      name: 'Тестовый контур', counts: [8, 12, 10], rates: [1, 1, 1],
      reasons: [{ name: 'Проверка', type: 'Тест', counts: [8, 12, 10], rates: [1, 1, 1] }],
    }],
  }],
  label_notes: { 'Проверка': 'Синтетическое описание' },
};
const product = { id: 1, name: data.products[0].name, namespace: 'test', project_code: 'TEST' };
const responses = {
  '/api/data': { source: 'wb-tracker', generated_at: now, stale: false, data },
  '/api/settings': {
    products: [product],
    groups: [{ name: 'Тестовый контур', product_id: 1, labels: [{ label: 'Проверка' }] }],
  },
  '/api/products': { products: [product] },
  '/api/labels': { defaults: {}, notes: data.label_notes },
  '/api/sprints': { sprints: [] },
  '/api/users': { users: [{ ...admin, role: 'admin' }] },
  '/api/tracker/labels': { product_id: 1, labels: [{ label: 'Проверка', groups: ['Тестовый контур'] }], hidden: [] },
};
module.exports = { now, viewer, admin, anonymous, tasks, responses };
