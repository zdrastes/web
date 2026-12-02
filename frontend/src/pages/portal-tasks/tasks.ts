export const views = {
  project: ['Задачи проекта', 'Кэш WB Tracker'],
  today: [
    'Мои задачи на сегодня',
    'Открытые задачи · действия сохраняются в браузере',
  ],
  team: ['Мои задачи командные', 'Назначенные вам задачи'],
} as const;

export type TaskView = keyof typeof views;
export type Task = {
  id: string;
  cache_key: string;
  title: string;
  status: string;
  open: boolean;
  labels: string[];
  created_at: string | null;
  executor: string;
  executor_name: string;
};

export function initialView(search: string): TaskView {
  const view = new URLSearchParams(search).get('view');
  return view && Object.hasOwn(views, view) ? (view as TaskView) : 'project';
}

export function selectTasks<T extends Task>(
  tasks: T[],
  view: TaskView,
  username: string,
): T[] {
  if (view === 'project') return tasks;
  return tasks.filter(
    (task) => task.executor === username && (view !== 'today' || task.open),
  );
}

export const dailyLabels = {
  waiting: 'Ждёт действия',
  closed: 'Закрыто',
  moved: 'Перенесено',
};
export type DailyAction = { status: keyof typeof dailyLabels; date?: string };
export type DailyActions = Record<string, DailyAction>;

const moscow = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Moscow',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export const moscowDate = (date: string) => moscow.format(new Date(date));
export const displayDate = (date: string) =>
  date.split('-').reverse().join('.');
export const dailyStorageKey = (username: string) =>
  'supporthub.daily-task-actions.v1:' + username;

export function loadDailyActions(username: string): DailyActions {
  try {
    const value = JSON.parse(
      localStorage.getItem(dailyStorageKey(username)) ?? 'null',
    );
    return value && typeof value === 'object' && !Array.isArray(value)
      ? value
      : {};
  } catch {
    return {};
  }
}

const trackerStyles = new Map([
  ['новая', 'open'],
  ['в работе', 'dev'],
  ['передано в разработку', 'dev'],
  ['перерасчёт', 'recalc'],
  ['перерасчет', 'recalc'],
  ['ожидаем фикс', 'fix'],
  ['завершенная', 'closed'],
  ['завершённая', 'closed'],
  ['закрыта', 'closed'],
]);

export const trackerStyle = (status: string) =>
  trackerStyles.get(status.toLowerCase()) ?? 'other';
