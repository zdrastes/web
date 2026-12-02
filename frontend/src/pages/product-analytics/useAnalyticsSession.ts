import { onScopeDispose, ref, shallowRef } from 'vue';

export interface AnalyticsUser {
  username: string;
  display_name?: string;
  is_admin: boolean;
  permissions?: string[];
}

export type AnalyticsApi = <T>(
  path: string,
  options?: RequestInit,
) => Promise<T>;

export function jsonRequest(
  method: 'POST' | 'PUT',
  body: unknown,
): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

class SessionExpired extends Error {}

function formatDate(iso: string) {
  return new Date(iso).toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

interface ReportResponse<Data> {
  data?: Data;
  stale: boolean;
  generated_at: string;
}

export function useAnalyticsSession<
  Data extends { products: unknown[]; weeks: string[] },
>() {
  const me = ref<AnalyticsUser | null>(null);
  const login = ref(false);
  const report = shallowRef<{ data: Data; customPeriod: boolean } | null>(null);
  const syncStatus = ref('');
  const message = ref({ text: '', error: false });
  const syncing = ref(false);
  const settingsOpen = ref(false);
  const dateFrom = ref('');
  const dateTo = ref('');
  let reportRange = '';
  let reportRevision = 0;
  let syncTimer: ReturnType<typeof setTimeout> | undefined;

  onScopeDispose(() => {
    reportRevision++;
    clearTimeout(syncTimer);
  });

  function hasPermission(permission: string) {
    return me.value?.permissions?.includes(permission) ?? false;
  }

  function showLogin() {
    reportRevision++;
    me.value = null;
    login.value = true;
    settingsOpen.value = false;
    report.value = null;
    noteSync('');
    reportMessage('');
  }

  const api: AnalyticsApi = async (path, options) => {
    const response = await fetch(path, options);
    if (response.status === 401) {
      showLogin();
      throw new SessionExpired('unauthorized');
    }
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.detail || 'HTTP ' + response.status);
    return body;
  };

  function noteSync(text: string, hideAfterSeconds = 0) {
    clearTimeout(syncTimer);
    syncStatus.value = text;
    if (hideAfterSeconds)
      syncTimer = setTimeout(() => {
        syncStatus.value = '';
      }, hideAfterSeconds * 1000);
  }

  function reportMessage(text: string, error = false) {
    message.value = { text, error };
  }

  async function loadData() {
    if (!hasPermission('dashboard')) return null;
    const revision = ++reportRevision;
    const customPeriod = Boolean(reportRange);
    const query = customPeriod
      ? '?' +
        new URLSearchParams({
          date_from: dateFrom.value,
          date_to: dateTo.value,
        })
      : '';
    try {
      const payload = await api<ReportResponse<Data>>('/api/data' + query);
      if (revision !== reportRevision) return null;
      const data = payload.data;
      if (
        Array.isArray(data?.products) &&
        data.products.length &&
        Array.isArray(data?.weeks) &&
        data.weeks.length
      ) {
        report.value = { data, customPeriod };
        noteSync(payload.stale ? 'Показаны данные из кэша' : '');
        reportMessage(
          payload.stale
            ? 'Последняя синхронизация завершилась с ошибкой. Показаны данные из кэша.'
            : 'WB Tracker · отчёт сформирован ' +
                formatDate(payload.generated_at) +
                '.',
          payload.stale,
        );
      } else {
        report.value = null;
        noteSync('Данных нет — назначьте метки группам в настройках');
        reportMessage(
          'Пока нет данных: назначьте метки группам в «Настройках».',
          true,
        );
      }
      return payload;
    } catch (error) {
      if (revision !== reportRevision || error instanceof SessionExpired)
        return null;
      const status = 'Данные недоступны (' + errorMessage(error) + ')';
      noteSync(status);
      reportMessage(status + ' — показаны сохранённые значения.', true);
      return null;
    }
  }

  function changeRange() {
    if (!hasPermission('period')) return;
    const range =
      dateFrom.value && dateTo.value ? dateFrom.value + '|' + dateTo.value : '';
    if (range === reportRange) return;
    reportRange = range;
    try {
      sessionStorage.setItem('l2-report-range', range);
    } catch {
      // The selected range still applies when session storage is unavailable.
    }
    void loadData();
  }

  function clearRange() {
    if (!reportRange) return;
    dateFrom.value = '';
    dateTo.value = '';
    changeRange();
  }

  async function refresh() {
    if (syncing.value || !hasPermission('sync')) return;
    syncing.value = true;
    noteSync('Обновление списка задач из трекера…');
    try {
      await api('/api/sync', { method: 'POST' });
      const payload = await loadData();
      if (payload?.stale) {
        noteSync(
          'Обновлено, но трекер недоступен: показан кэш от ' +
            formatDate(payload.generated_at),
        );
      } else if (payload || !hasPermission('dashboard')) {
        noteSync(
          'Список задач обновлён · ' + formatDate(new Date().toISOString()),
          8,
        );
      }
    } catch (error) {
      if (!(error instanceof SessionExpired))
        noteSync('Обновить не удалось: ' + errorMessage(error));
    } finally {
      syncing.value = false;
    }
  }

  async function logout() {
    try {
      const response = await fetch('/auth/logout', { method: 'POST' });
      if (!response.ok && response.status !== 401) throw new Error();
      const body = await response.json();
      location.href = body.logout_url || '/';
    } catch {
      noteSync('Не удалось выйти. Повторите попытку.');
    }
  }

  async function init() {
    try {
      const user = await api<AnalyticsUser>('/api/me');
      if (!user.username) {
        showLogin();
        return;
      }
      me.value = user;
      if (hasPermission('period')) {
        try {
          reportRange = sessionStorage.getItem('l2-report-range') || '';
          [dateFrom.value = '', dateTo.value = ''] = reportRange.split('|');
        } catch {
          // Start with the default report when session storage is unavailable.
        }
      }
      await loadData();
    } catch {
      showLogin();
    }
  }

  return {
    me,
    login,
    report,
    syncStatus,
    message,
    syncing,
    settingsOpen,
    dateFrom,
    dateTo,
    hasPermission,
    api,
    reportMessage,
    changeRange,
    clearRange,
    loadData,
    refresh,
    logout,
    init,
  };
}
