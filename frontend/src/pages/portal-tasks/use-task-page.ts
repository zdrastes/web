import {
  computed,
  nextTick,
  onMounted,
  onUnmounted,
  reactive,
  ref,
  watch,
} from 'vue';
import {
  dailyLabels,
  dailyStorageKey,
  displayDate,
  initialView,
  loadDailyActions,
  moscowDate,
  selectTasks,
  trackerStyle,
  views,
  type DailyAction,
  type DailyActions,
  type Task,
  type TaskView,
} from './tasks';

type DatedTask = Task & { date: string };
type Field = 'status' | 'tag' | 'date';
type Filter = Exclude<Field, 'date'>;
type Me = {
  username: string | null;
  display_name: string | null;
  permissions: string[];
};
const columns = { status: 'Статус', tag: 'Метка', date: 'Дата' };
const collator = new Intl.Collator('ru');
const pageSize = 20;

export function useTaskPage() {
  const view = ref(initialView(location.search));
  const tasks = ref<DatedTask[]>([]);
  const ready = ref(false);
  const error = ref('');
  const username = ref('');
  const accountName = ref('');
  const profileOpen = ref(false);
  const dailyActions = ref<DailyActions>({});
  const feedback = ref('');
  const moveError = ref('');
  const moveValue = ref('');
  const moving = ref<DatedTask>();
  const picker = ref<HTMLDialogElement>();
  const moveDialog = ref<HTMLDialogElement>();
  const help = ref<HTMLDialogElement>();
  const search = ref<HTMLInputElement>();
  const moveDate = ref<HTMLInputElement>();
  const profile = ref<HTMLElement>();
  const profileButton = ref<HTMLButtonElement>();
  const query = ref('');
  const editing = ref<Filter>('status');
  const filters = reactive({ status: '', tag: '' });
  const sortKey = ref<Field>('status');
  const direction = ref(1);
  const page = ref(1);

  const today = computed(() => view.value === 'today');
  const subtitle = computed(() => views[view.value][1]);
  const initials = computed(() =>
    accountName.value
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0])
      .join('')
      .toUpperCase(),
  );
  const visible = computed(() =>
    selectTasks(tasks.value, view.value, username.value),
  );
  const dailyStatus = (task: Task) => {
    const status = dailyActions.value[task.cache_key]?.status;
    return Object.hasOwn(dailyLabels, status) ? status : 'waiting';
  };
  const status = (task: Task) =>
    today.value ? dailyStatus(task) : task.status;
  const dayLabels = computed<Record<string, string>>(() =>
    today.value
      ? dailyLabels
      : Object.fromEntries(
          [...new Set(tasks.value.map((task) => task.status))].map((value) => [
            value,
            value,
          ]),
        ),
  );
  const tags = computed(() =>
    [...new Set(tasks.value.flatMap((task) => task.labels))].sort(
      collator.compare,
    ),
  );
  const shownStatus = (task: Task) => {
    const value = status(task);
    const date =
      today.value && value === 'moved'
        ? dailyActions.value[task.cache_key]?.date
        : undefined;
    return date ? 'Перенесено на ' + displayDate(date) : dayLabels.value[value];
  };
  const style = (value: string) => (today.value ? value : trackerStyle(value));
  const chart = computed(() => {
    const counts = new Map(
      Object.keys(dayLabels.value).map((value) => [value, 0]),
    );
    for (const task of visible.value) {
      const value = status(task);
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
    return Object.entries(dayLabels.value).map(([value, label]) => {
      const count = counts.get(value) ?? 0;
      return {
        value,
        label,
        count,
        width: count
          ? Math.max(2, (100 * count) / visible.value.length) + '%'
          : '0',
      };
    });
  });
  const openCount = computed(() =>
    today.value
      ? visible.value.filter((task) => status(task) === 'waiting').length
      : visible.value.filter((task) => task.open).length,
  );
  const options = computed(() => {
    const term = query.value.trim().toLocaleLowerCase('ru');
    const candidates =
      editing.value === 'tag'
        ? tags.value.map((tag) => [tag, tag])
        : Object.entries(dayLabels.value);
    return candidates.filter(([, label]) =>
      label.toLocaleLowerCase('ru').includes(term),
    );
  });
  const matches = computed(() => {
    const order = Object.keys(dayLabels.value);
    return visible.value
      .filter(
        (task) =>
          (!filters.status || status(task) === filters.status) &&
          (!filters.tag || task.labels.includes(filters.tag)),
      )
      .sort((a, b) => {
        if (sortKey.value === 'date')
          return direction.value * a.date.localeCompare(b.date);
        if (sortKey.value === 'tag')
          return (
            direction.value *
            collator.compare(a.labels.join(', '), b.labels.join(', '))
          );
        return (
          direction.value *
          (order.indexOf(status(a)) - order.indexOf(status(b)))
        );
      });
  });
  const pageCount = computed(() => Math.ceil(matches.value.length / pageSize));
  const currentPage = computed(() =>
    Math.min(page.value, Math.max(1, pageCount.value)),
  );
  watch(pageCount, () => {
    page.value = currentPage.value;
  });
  const rows = computed(() =>
    matches.value.slice(
      (currentPage.value - 1) * pageSize,
      currentPage.value * pageSize,
    ),
  );
  const numbers = computed(() => {
    const first = Math.max(
      1,
      Math.min(currentPage.value - 1, pageCount.value - 2),
    );
    return Array.from(
      { length: Math.min(3, pageCount.value) },
      (_, index) => first + index,
    );
  });
  const empty = computed(() =>
    !ready.value
      ? ''
      : error.value ||
        (matches.value.length
          ? ''
          : tasks.value.length
            ? 'Нет задач по выбранным фильтрам.'
            : 'Кэш WB Tracker пока пуст.'),
  );

  function reset() {
    page.value = 1;
    filters.status = '';
    filters.tag = '';
    sortKey.value = 'status';
    direction.value = 1;
  }
  function resetAndFocus() {
    reset();
    document
      .querySelector<HTMLElement>('[data-sort="status"]')
      ?.focus({ preventScroll: true });
  }
  function switchView(value: TaskView) {
    view.value = value;
    feedback.value = '';
    reset();
  }
  function sort(value: Field) {
    direction.value = sortKey.value === value ? -direction.value : 1;
    sortKey.value = value;
    page.value = 1;
  }
  const sortName = (field: Field) =>
    columns[field] +
    ': сортировать ' +
    (sortKey.value === field && direction.value === 1
      ? 'по убыванию'
      : 'по возрастанию');
  const arrow = (field: Field) =>
    sortKey.value === field ? (direction.value === 1 ? '↑' : '↓') : '↕';
  const filterName = (field: Filter) =>
    filters[field]
      ? columns[field] +
        ': ' +
        (field === 'tag' ? filters.tag : dayLabels.value[filters.status])
      : columns[field];
  const focusFilter = () =>
    document
      .querySelector<HTMLElement>(
        '[data-column-filter="' + editing.value + '"]',
      )
      ?.focus({ preventScroll: true });

  async function goToPage(target: number) {
    if (target === currentPage.value) return;
    page.value = target;
    await nextTick();
    document
      .querySelector<HTMLElement>('#tasks-pagination [aria-current="page"]')
      ?.focus({ preventScroll: true });
    document.getElementById('tasks-title')?.scrollIntoView({ block: 'start' });
  }
  async function openPicker(field: Filter) {
    editing.value = field;
    query.value = '';
    await nextTick();
    picker.value?.showModal();
    if (field === 'tag') search.value?.focus();
    else
      picker.value
        ?.querySelector<HTMLElement>('[aria-pressed="true"]')
        ?.focus();
  }
  function applyFilter(value: string) {
    filters[editing.value] = value;
    page.value = 1;
    picker.value?.close();
  }
  function save(task: Task, action: DailyAction, message = feedback) {
    const updated = { ...dailyActions.value, [task.cache_key]: action };
    try {
      localStorage.setItem(
        dailyStorageKey(username.value),
        JSON.stringify(updated),
      );
    } catch {
      message.value = 'Не удалось сохранить изменение в браузере.';
      return false;
    }
    dailyActions.value = updated;
    feedback.value = '';
    return true;
  }
  async function openMove(task: DatedTask) {
    moving.value = task;
    moveValue.value = dailyActions.value[task.cache_key]?.date || '';
    moveError.value = '';
    await nextTick();
    moveDialog.value?.showModal();
    moveDate.value?.focus();
    try {
      moveDate.value?.showPicker?.();
    } catch {
      /* Optional native picker */
    }
  }
  function submitMove() {
    if (!moving.value || !moveValue.value || !moveDate.value?.validity.valid)
      return;
    if (
      save(moving.value, { status: 'moved', date: moveValue.value }, moveError)
    )
      moveDialog.value?.close();
  }
  async function logout() {
    profileOpen.value = false;
    try {
      const response = await fetch('/auth/logout', { method: 'POST' });
      if (!response.ok && response.status !== 401)
        throw new Error('Logout failed');
      const { logout_url: logoutUrl } = await response.json();
      location.replace(logoutUrl || '/');
    } catch {
      feedback.value = 'Не удалось выйти. Повторите попытку.';
    }
  }
  function closeProfileOnClick(event: MouseEvent) {
    if (event.target instanceof Node && !profile.value?.contains(event.target))
      profileOpen.value = false;
  }
  function closeProfileOnKey(event: KeyboardEvent) {
    if (event.key === 'Escape' && profileOpen.value) {
      profileOpen.value = false;
      profileButton.value?.focus();
    }
  }
  onMounted(async () => {
    document.addEventListener('click', closeProfileOnClick);
    document.addEventListener('keydown', closeProfileOnKey);
    try {
      const me: Me = await fetch('/api/me').then((response) => response.json());
      if (!me.username) return location.replace('/');
      username.value = me.username;
      accountName.value = me.display_name || me.username;
      dailyActions.value = loadDailyActions(me.username);
      const response = await fetch(
        '/portal/api/tasks?personal=' + !me.permissions.includes('settings'),
      );
      if (!response.ok) throw new Error('Tasks unavailable');
      const payload: { tasks: Task[] } = await response.json();
      tasks.value = payload.tasks.map((task) => ({
        ...task,
        date: task.created_at ? moscowDate(task.created_at) : '',
      }));
    } catch {
      error.value = 'Не удалось загрузить задачи WB Tracker.';
    } finally {
      ready.value = true;
    }
  });
  onUnmounted(() => {
    document.removeEventListener('click', closeProfileOnClick);
    document.removeEventListener('keydown', closeProfileOnKey);
  });
  return {
    view,
    today,
    subtitle,
    ready,
    username,
    accountName,
    initials,
    profileOpen,
    feedback,
    moveError,
    moveValue,
    moving,
    picker,
    moveDialog,
    help,
    search,
    moveDate,
    profile,
    profileButton,
    query,
    editing,
    filters,
    sortKey,
    direction,
    visible,
    shownStatus,
    status,
    style,
    chart,
    openCount,
    options,
    matches,
    pageCount,
    currentPage,
    rows,
    numbers,
    empty,
    resetAndFocus,
    switchView,
    sort,
    sortName,
    arrow,
    filterName,
    focusFilter,
    goToPage,
    openPicker,
    applyFilter,
    save,
    openMove,
    submitMove,
    logout,
  };
}
