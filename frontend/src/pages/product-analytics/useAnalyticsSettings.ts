import { computed, ref, watch } from 'vue';
import {
  type AnalyticsApi,
  type AnalyticsUser,
  errorMessage,
  jsonRequest,
} from './useAnalyticsSession';

interface ProductFields {
  name: string;
  namespace: string;
  project_code: string;
}

interface Product extends ProductFields {
  id: number;
}

interface GroupSpec {
  product_id: number;
  name: string;
  category: string | null;
  labels: { label: string; category: string | null }[];
}

type Group = GroupSpec & { key: number };

interface SprintSpec {
  name: string;
  date_from: string;
  date_to: string;
}

type Sprint = SprintSpec & { key: number };
type Notes = Record<string, string>;

interface TrackerLabels {
  labels: { label: string; groups: string[] }[];
  hidden: string[];
}

interface SiteUser {
  username: string;
  display_name: string;
  role: keyof typeof USER_ROLES;
  permissions: string[];
}

export const SETTINGS_TABS = [
  { key: 'products', permission: 'settings', label: 'Настройки проектов' },
  { key: 'groups', permission: 'settings', label: 'Настройки групп' },
  { key: 'sprints', permission: 'sprints', label: 'Настройки спринта' },
  { key: 'labels', permission: 'settings', label: 'Настройки меток' },
  { key: 'users', permission: 'users', label: 'Пользователи' },
] as const;

export const USER_FUNCTIONS = [
  { key: 'dashboard', label: 'Доступ к отчёту' },
  { key: 'sync', label: 'Обновить данные' },
  { key: 'settings', label: 'Проекты, группы, метки' },
  { key: 'period', label: 'Период отчёта (свои даты и выбор спринтов)' },
  { key: 'sprints', label: 'Спринты (изменение периодов)' },
  { key: 'users', label: 'Пользователи' },
];

export const USER_ROLES = {
  admin: 'Админ',
  editor: 'Редактор',
  viewer: 'Наблюдатель',
};

const USER_ROLE_PRESETS = {
  admin: USER_FUNCTIONS.map((func) => func.key),
  editor: ['dashboard', 'sync', 'settings', 'period', 'sprints'],
  viewer: ['dashboard'],
};

function sprintValidationError(sprints: Sprint[]) {
  for (const sprint of sprints) {
    const name = sprint.name.trim();
    if (!name) return 'У каждого спринта должно быть имя';
    if (!sprint.date_from || !sprint.date_to)
      return 'У спринта «' + name + '» должны быть даты начала и конца';
    if (sprint.date_to < sprint.date_from)
      return 'У спринта «' + name + '» дата конца раньше даты начала';
  }
  const ordered = [...sprints].sort((a, b) =>
    a.date_from.localeCompare(b.date_from),
  );
  for (const [index, sprint] of ordered.entries()) {
    const next = ordered[index + 1];
    if (next && sprint.date_to >= next.date_from) {
      return (
        'Диапазоны спринтов «' +
        sprint.name.trim() +
        '» и «' +
        next.name.trim() +
        '» пересекаются'
      );
    }
  }
  return '';
}

export function useAnalyticsSettings(
  isOpen: () => boolean,
  activeUser: () => AnalyticsUser | null,
  api: AnalyticsApi,
  reloadReport: () => void,
) {
  const activeTab = ref<(typeof SETTINGS_TABS)[number]['key']>('groups');
  const message = ref('');
  const loading = ref(false);
  const busy = ref(false);
  const products = ref<Product[]>([]);
  const groups = ref<Group[]>([]);
  const sprints = ref<Sprint[]>([]);
  const selectedProduct = ref<number | null>(null);
  const labelsProduct = ref<number | null>(null);
  const productEditing = ref<(ProductFields & { id?: number }) | null>(null);
  const trackerLabels = ref<Record<number, TrackerLabels>>({});
  const notesSearch = ref('');
  const labelNotes = ref<Notes>({});
  const notesDefaults = ref<Notes>({});
  const notes = ref<Notes>({});
  const users = ref<SiteUser[]>([]);
  const userEditing = ref<(SiteUser & { isNew?: boolean }) | null>(null);
  let nextKey = 0;
  let loadRevision = 0;
  let pendingUpdate: Promise<void> | null = null;

  const has = (permission: string) =>
    activeUser()?.permissions?.includes(permission) ?? false;
  const managedGroups = computed(() =>
    groups.value.filter((group) => group.product_id === selectedProduct.value),
  );
  const currentTrackerLabels = computed(
    () => trackerLabels.value[selectedProduct.value ?? 0]?.labels || [],
  );
  const labelTrackerLabels = computed(
    () => trackerLabels.value[labelsProduct.value ?? 0],
  );
  const hiddenNotes = computed(() => labelTrackerLabels.value?.hidden || []);
  const unassigned = computed(() => {
    const assigned = new Set(
      managedGroups.value.flatMap((group) =>
        group.labels.map((item) => item.label),
      ),
    );
    const hidden = new Set(
      trackerLabels.value[selectedProduct.value ?? 0]?.hidden || [],
    );
    return currentTrackerLabels.value
      .map((item) => item.label)
      .filter((label) => !assigned.has(label) && !hidden.has(label));
  });
  const noteItems = computed(() => {
    const filter = notesSearch.value.trim().toLowerCase();
    const hidden = new Set(hiddenNotes.value);
    return (labelTrackerLabels.value?.labels || [])
      .filter(
        ({ label }) =>
          !hidden.has(label) &&
          (!filter ||
            label.toLowerCase().includes(filter) ||
            noteValue(label).toLowerCase().includes(filter)),
      )
      .sort((a, b) => a.label.localeCompare(b.label, 'ru'));
  });
  const editingSelf = computed(
    () => userEditing.value?.username === activeUser()?.username,
  );

  function noteValue(label: string) {
    return (
      notes.value[label] ??
      labelNotes.value[label] ??
      notesDefaults.value[label] ??
      ''
    );
  }

  async function reloadLabels(id: number | null) {
    if (!id) return;
    const revision = loadRevision;
    const labels = await api<TrackerLabels>(
      '/api/tracker/labels?product=' + id,
    );
    if (revision === loadRevision) trackerLabels.value[id] = labels;
  }

  async function openSettings() {
    const revision = ++loadRevision;
    message.value = 'Загрузка…';
    loading.value = true;
    if (pendingUpdate) await pendingUpdate;
    if (revision !== loadRevision) return;
    message.value = 'Загрузка…';
    products.value = [];
    groups.value = [];
    sprints.value = [];
    users.value = [];
    selectedProduct.value = null;
    labelsProduct.value = null;
    productEditing.value = null;
    userEditing.value = null;
    activeTab.value = has('settings')
      ? 'groups'
      : has('sprints')
        ? 'sprints'
        : 'users';
    try {
      const [settings, labels, sprintData, userData] = await Promise.all([
        has('settings')
          ? api<{ products: Product[]; groups: GroupSpec[] }>('/api/settings')
          : null,
        has('settings')
          ? api<{ notes: Notes; defaults: Notes }>('/api/labels')
          : null,
        has('sprints') ? api<{ sprints: SprintSpec[] }>('/api/sprints') : null,
        has('users') ? api<{ users: SiteUser[] }>('/api/users') : null,
      ]);
      if (revision !== loadRevision) return;
      products.value = settings?.products || [];
      groups.value = (settings?.groups || []).map((group) => ({
        ...group,
        key: ++nextKey,
      }));
      sprints.value = (sprintData?.sprints || []).map((sprint) => ({
        ...sprint,
        key: ++nextKey,
      }));
      users.value = userData?.users || [];
      labelNotes.value = labels?.notes || {};
      notesDefaults.value = labels?.defaults || {};
      notes.value = {};
      trackerLabels.value = {};
      selectedProduct.value = products.value[0]?.id ?? null;
      labelsProduct.value = selectedProduct.value;
      productEditing.value = null;
      userEditing.value = null;
      if (has('settings')) await reloadLabels(selectedProduct.value);
      if (revision === loadRevision) message.value = '';
    } catch (error) {
      if (revision === loadRevision)
        message.value =
          'Не удалось загрузить настройки: ' + errorMessage(error);
    } finally {
      if (revision === loadRevision) loading.value = false;
    }
  }

  watch(isOpen, (open) => {
    if (open) void openSettings();
    else loadRevision++;
  });

  function update(errorPrefix: string, operation: () => Promise<void>) {
    if (busy.value || loading.value) return;
    busy.value = true;
    const revision = loadRevision;
    pendingUpdate = operation()
      .catch((error) => {
        if (revision === loadRevision)
          message.value = errorPrefix + ': ' + errorMessage(error);
      })
      .finally(() => {
        busy.value = false;
        pendingUpdate = null;
      });
    return pendingUpdate;
  }

  function selectProduct(
    product: Product,
    mode: 'products' | 'groups' | 'labels',
  ) {
    if (mode === 'labels') {
      labelsProduct.value = product.id;
    } else {
      selectedProduct.value = product.id;
      if (mode === 'products') productEditing.value = { ...product };
    }
    return update('Не удалось загрузить метки', () => reloadLabels(product.id));
  }

  function saveProduct() {
    const editing = productEditing.value;
    if (!editing) return;
    const body = {
      name: editing.name.trim(),
      namespace: editing.namespace.trim(),
      project_code: editing.project_code.trim(),
    };
    if (!body.name) {
      message.value = 'Укажите название проекта';
      return;
    }
    return update('Не удалось сохранить проект', async () => {
      const before = new Set(products.value.map((product) => product.id));
      const result = await api<{ products: Product[] }>(
        editing.id ? '/api/products/' + editing.id : '/api/products',
        jsonRequest(editing.id ? 'PUT' : 'POST', body),
      );
      products.value = result.products;
      if (!editing.id)
        selectedProduct.value =
          products.value.find((product) => !before.has(product.id))?.id ??
          selectedProduct.value;
      productEditing.value = null;
      message.value = 'Проект сохранён';
    });
  }

  function deleteProduct() {
    const product = products.value.find(
      (item) => item.id === productEditing.value?.id,
    );
    if (
      !product ||
      !confirm(
        'Удалить проект «' + product.name + '» с его группами и метками?',
      )
    )
      return;
    return update('Не удалось удалить проект', async () => {
      const result = await api<{ products: Product[]; groups: GroupSpec[] }>(
        '/api/products/' + product.id,
        { method: 'DELETE' },
      );
      products.value = result.products;
      groups.value = result.groups.map((group) => ({
        ...group,
        key: ++nextKey,
      }));
      if (selectedProduct.value === product.id)
        selectedProduct.value = products.value[0]?.id ?? null;
      if (labelsProduct.value === product.id)
        labelsProduct.value = selectedProduct.value;
      delete trackerLabels.value[product.id];
      productEditing.value = null;
      message.value = 'Проект удалён';
      await reloadLabels(selectedProduct.value);
    });
  }

  function addGroup() {
    if (loading.value) return;
    if (!selectedProduct.value) {
      message.value = 'Сначала добавьте проект';
      return;
    }
    groups.value.push({
      key: ++nextKey,
      product_id: selectedProduct.value,
      name: 'Новая группа',
      category: '',
      labels: [],
    });
  }

  function moveGroup(group: Group, step: number) {
    const target =
      managedGroups.value[managedGroups.value.indexOf(group) + step];
    if (!target) return;
    const from = groups.value.indexOf(group);
    const to = groups.value.indexOf(target);
    [groups.value[to]!, groups.value[from]!] = [group, target];
  }

  function removeGroup(group: Group) {
    if (groups.value.length <= 1) {
      message.value = 'Нужна хотя бы одна группа';
      return;
    }
    if (confirm('Удалить группу «' + (group.name || 'без названия') + '»?')) {
      groups.value = groups.value.filter((item) => item !== group);
    }
  }

  function addSprint() {
    if (loading.value) return;
    sprints.value.push({
      key: ++nextKey,
      name: '',
      date_from: '',
      date_to: '',
    });
  }

  function reload() {
    return update('Не удалось обновить метки', async () => {
      const id = labelsProduct.value;
      await reloadLabels(id);
      message.value = trackerLabels.value[id ?? 0]?.labels.length
        ? 'Список меток обновлён'
        : 'Список меток пуст: синхронизируйте трекер (кнопка «Обновить»), затем повторите.';
    });
  }

  function setHiddenLabel(label: string, hidden: boolean) {
    const product = labelsProduct.value;
    if (!product) return;
    if (
      hidden &&
      !confirm(
        'Удалить метку «' +
          label +
          '» из списка? Вернуть её можно в блоке «Удалённые метки».',
      )
    )
      return;
    return update('Не удалось обновить список меток', async () => {
      const labels = new Set(hiddenNotes.value);
      if (hidden) labels.add(label);
      else labels.delete(label);
      trackerLabels.value[product] = await api<TrackerLabels>(
        '/api/tracker/labels/hidden?product=' + product,
        jsonRequest('PUT', { labels: [...labels] }),
      );
      message.value = hidden ? 'Метка удалена' : 'Метка возвращена в список';
    });
  }

  function selectUser(user?: SiteUser) {
    if (loading.value) return;
    userEditing.value = user
      ? { ...user, permissions: [...(user.permissions || [])] }
      : {
          isNew: true,
          username: '',
          display_name: '',
          role: 'viewer',
          permissions: [...USER_ROLE_PRESETS.viewer],
        };
  }

  function applyRolePreset() {
    const user = userEditing.value;
    if (user) user.permissions = [...USER_ROLE_PRESETS[user.role]];
  }

  function saveUser() {
    const user = userEditing.value;
    if (!user || !activeUser()?.is_admin) return;
    if (!user.username) {
      message.value = 'Укажите логин';
      return;
    }
    return update('Не удалось сохранить', async () => {
      const body = {
        display_name: user.display_name || '',
        ...(user.isNew ? { username: user.username } : {}),
        ...(editingSelf.value
          ? {}
          : { role: user.role, permissions: user.permissions }),
      };
      const path = user.isNew
        ? '/api/users'
        : '/api/users/' + encodeURIComponent(user.username);
      const response = await api<{ users: SiteUser[] }>(
        path,
        jsonRequest(user.isNew ? 'POST' : 'PUT', body),
      );
      users.value = response.users;
      userEditing.value = null;
      message.value = user.isNew ? 'Пользователь создан' : 'Сохранено';
    });
  }

  function save() {
    if (busy.value || loading.value) return;
    const manageSettings = has('settings');
    const manageSprints = has('sprints');
    if (!manageSettings && !manageSprints) return;
    if (manageSettings && groups.value.some((group) => !group.name.trim())) {
      message.value = 'У каждой группы должно быть имя';
      return;
    }
    const validation = manageSprints
      ? sprintValidationError(sprints.value)
      : '';
    if (validation) {
      message.value = validation;
      return;
    }
    return update('Не удалось сохранить', async () => {
      const counts: string[] = [];
      if (manageSprints) {
        const values = sprints.value.map(({ name, date_from, date_to }) => ({
          name: name.trim(),
          date_from,
          date_to,
        }));
        await api('/api/sprints', jsonRequest('PUT', { sprints: values }));
        counts.push('спринтов ' + values.length);
      }
      if (manageSettings) {
        const visibleNotes = (labelTrackerLabels.value?.labels || [])
          .filter(({ label }) => !hiddenNotes.value.includes(label))
          .map(({ label }) => [label, noteValue(label)] as const);
        const values = {
          ...labelNotes.value,
          ...Object.fromEntries(visibleNotes),
          ...notes.value,
        };
        const saved = await api<{ notes: Notes }>(
          '/api/labels',
          jsonRequest('PUT', { notes: values }),
        );
        labelNotes.value = saved.notes || {};
        notes.value = {};
        const specs = groups.value.map(
          ({ name, category, product_id, labels }) => ({
            name: name.trim(),
            category: category || null,
            product_id,
            labels: labels.map((item) => ({
              label: item.label,
              category: item.category || null,
            })),
          }),
        );
        await api('/api/settings', jsonRequest('PUT', { groups: specs }));
        counts.push(
          'групп ' +
            specs.length +
            ', меток ' +
            specs.reduce((sum, group) => sum + group.labels.length, 0) +
            ', расшифровок ' +
            Object.values(values).filter((value) => value.trim()).length,
        );
      }
      message.value = 'Сохранено: ' + counts.join(', ');
      reloadReport();
    });
  }

  return {
    activeTab,
    message,
    loading,
    busy,
    products,
    sprints,
    selectedProduct,
    labelsProduct,
    productEditing,
    managedGroups,
    unassigned,
    notesSearch,
    notes,
    noteItems,
    hiddenNotes,
    users,
    userEditing,
    editingSelf,
    has,
    noteValue,
    selectProduct,
    saveProduct,
    deleteProduct,
    addGroup,
    moveGroup,
    removeGroup,
    addSprint,
    reload,
    setHiddenLabel,
    selectUser,
    applyRolePreset,
    saveUser,
    save,
  };
}
