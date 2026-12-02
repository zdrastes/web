<script setup lang="ts">
/* eslint-disable no-undef -- vue-tsc checks browser globals and DOM types in this TypeScript block. */
import {
  computed,
  onMounted,
  onUnmounted,
  reactive,
  ref,
  watch,
  watchEffect,
} from 'vue';
import { drawLineChart, drawProblemBars } from './analytics-charts';
import {
  dataIssues,
  delta,
  n,
  pct,
  pp,
  proportion,
  rankChanges,
  rate,
  reasonName,
  signed,
  sortedReasons,
  summarizeWeek,
  trend,
} from './analytics-report';
import type { Metric, ReportData, ReportGroup, View } from './analytics-report';
import { downloadOfflineReport } from './download-offline-report';

const props = withDefaults(
  defineProps<{
    data: unknown;
    sourceName?: string;
    sourceSheet?: string | null;
    allowPeriod?: boolean;
    mainBack?: boolean;
    customPeriod?: boolean;
    message?: string;
    messageError?: boolean;
    dateFrom?: string;
    dateTo?: string;
  }>(),
  {
    sourceName: 'Книга2.xlsx',
    sourceSheet: null,
    message: '',
    dateFrom: '',
    dateTo: '',
  },
);
const emit = defineEmits<{
  'update:dateFrom': [value: string];
  'update:dateTo': [value: string];
  'week-change': [value: string];
}>();

const emptyData: ReportData = { weeks: [], products: [] };
const report = computed(() => (props.data ?? emptyData) as ReportData);
const weeks = computed(() => report.value.weeks);
const products = computed(() => report.value.products);
const hasReport = computed(
  () => weeks.value.length > 0 && products.value.length > 0,
);
const state = reactive({
  week: '',
  project: '',
  group: 0,
  view: 'weekSummary' as View,
  metric: 'counts' as Metric,
  overallMetric: 'counts' as Metric,
  reason: null as number | null,
});
const views = ['weekSummary', 'overview', 'matrix'];
const metrics = ['counts', 'rates'] as const;
const storageKey = 'l2-report-view-v4';
let initialWeek = '';
try {
  const saved = JSON.parse(sessionStorage.getItem(storageKey) || '{}');
  if (typeof saved.week === 'string') initialWeek = saved.week;
  if (typeof saved.project === 'string') state.project = saved.project;
  if (views.includes(saved.view)) state.view = saved.view;
  if (metrics.includes(saved.metric)) state.metric = saved.metric;
  if (metrics.includes(saved.overallMetric))
    state.overallMetric = saved.overallMetric;
} catch {
  // Continue with the default view if session storage is unavailable.
}

watch(
  report,
  (current) => {
    if (!current.weeks.length || !current.products.length) return;
    const exportedWeeks = !props.customPeriod
      ? current.default_weeks?.filter((week) => current.weeks.includes(week))
      : undefined;
    const selectableWeeks = exportedWeeks?.length
      ? exportedWeeks
      : current.weeks;
    state.week = selectableWeeks.includes(initialWeek)
      ? initialWeek
      : (selectableWeeks.at(-1) ?? '');
    initialWeek = '';
    state.reason = null;
    const selected = current.products.find(
      (product) => product.name === state.project,
    );
    if (!selected) {
      state.project = current.products[0].name;
      state.group = 0;
    } else if (!selected.groups[state.group]) {
      state.group = 0;
    }
  },
  { immediate: true },
);

watch(state, () => {
  try {
    sessionStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    // The report remains usable when session storage is unavailable.
  }
});

const index = computed(() => weeks.value.indexOf(state.week));
const project = computed(
  () =>
    products.value.find((product) => product.name === state.project) ??
    products.value[0],
);
const group = computed<ReportGroup>(
  () =>
    project.value?.groups[state.group] ??
    project.value?.groups[0] ?? {
      name: 'Без групп',
      counts: weeks.value.map(() => 0),
      reasons: [],
    },
);
const note = (name: string) => reasonName(report.value, name);
const reasons = computed(() => sortedReasons(group.value, index.value));
const previous = computed(() => weeks.value[index.value - 1]);
const displayWeeks = computed(() => {
  const choices = report.value.default_weeks ?? weeks.value;
  return state.week && !choices.includes(state.week)
    ? [...choices, state.week]
    : choices;
});
const weekSummary = computed(() => summarizeWeek(report.value, index.value));
const rankings = computed(() => [
  {
    direction: 1,
    title: 'Наибольший рост',
    id: 'week-growth',
    rows: rankChanges(products.value, index.value, 1),
  },
  {
    direction: -1,
    title: 'Наибольшее снижение',
    id: 'week-decrease',
    rows: rankChanges(products.value, index.value, -1),
  },
]);
const selectedGroupChange = computed(() =>
  delta(group.value.counts[index.value], group.value.counts[index.value - 1]),
);
const title = computed(() =>
  !hasReport.value
    ? 'Обращения L2'
    : state.view === 'weekSummary'
      ? 'Как прошла неделя'
      : state.view === 'matrix'
        ? 'Все группы · ' + project.value.name
        : group.value.name,
);
const navRange = computed(() =>
  weeks.value.length ? weeks.value[0] + ' — ' + weeks.value.at(-1) : '',
);
const sourceMeta = computed(() =>
  hasReport.value
    ? (props.sourceSheet ? props.sourceSheet + ' · ' : '') +
      products.value.length +
      ' проектов · ' +
      products.value.reduce((sum, item) => sum + item.groups.length, 0) +
      ' групп'
    : '',
);
const warning = computed(() => {
  if (!project.value) return '';
  const parts = [index.value - 1, index.value]
    .filter((i) => i >= 0)
    .flatMap((i) => dataIssues(project.value, weeks.value, i));
  return parts.length ? parts.join('. ') + '. Значения показаны как есть.' : '';
});
const insight = computed(() => {
  if (index.value < 1) return null;
  const changes = reasons.value.map((reason) => ({
    reason,
    change:
      delta(reason.counts[index.value], reason.counts[index.value - 1]) ?? 0,
  }));
  const increase = Math.max(0, ...changes.map((entry) => entry.change));
  const best = increase || Math.min(0, ...changes.map((entry) => entry.change));
  if (!best) return null;
  const names = changes
    .filter((entry) => entry.change === best)
    .map((entry) => note(entry.reason.name));
  return {
    change: best,
    text:
      names.join(', ') +
      ' — ' +
      (best > 0 ? 'наибольший рост' : 'наибольшее снижение') +
      ' среди указанных причин к ' +
      previous.value,
  };
});

const matrix = computed(() => {
  const groups = project.value?.groups ?? [];
  const i = index.value;
  const total = groups.reduce(
    (sum, series) => sum + (series.counts[i] ?? 0),
    0,
  );
  const priorTotal =
    i > 0
      ? groups.reduce((sum, series) => sum + (series.counts[i - 1] ?? 0), 0)
      : null;
  const changes =
    i > 0
      ? groups
          .map((series) => ({
            series,
            change: (series.counts[i] ?? 0) - (series.counts[i - 1] ?? 0),
          }))
          .sort((a, b) => b.change - a.change)
      : [];
  const up = changes[0];
  const down = changes.at(-1);
  // Equal decreases retain group order, as in the other rankings.
  const firstDown =
    down && changes.find((entry) => entry.change === down.change);
  return {
    max: Math.max(
      1,
      ...groups.flatMap((series) => series.counts.map((value) => value ?? 0)),
    ),
    total,
    priorTotal,
    up: up && up.change > 0 ? up.series.name + ' ' + signed(up.change) : '—',
    down:
      firstDown && firstDown.change < 0
        ? firstDown.series.name + ' ' + signed(firstDown.change)
        : '—',
  };
});

function chooseProject(name: string, groupIndex?: number) {
  if (
    state.project !== name ||
    (groupIndex != null && state.group !== groupIndex)
  )
    state.reason = null;
  state.project = name;
  if (groupIndex != null) state.group = groupIndex;
  state.view = 'overview';
}

function selectWeek(week: string) {
  if (weeks.value.includes(week)) state.week = week;
}

function changeWeek(event: Event) {
  const week = (event.target as HTMLSelectElement).value;
  selectWeek(week);
  emit('week-change', week);
}

function toggleReason(reason: number) {
  state.reason = state.reason === reason ? null : reason;
}

function openCell(groupIndex: number, week: string) {
  chooseProject(state.project, groupIndex);
  selectWeek(week);
}

const selectedReasonName = computed(() =>
  note(group.value.reasons[state.reason ?? -1]?.name ?? ''),
);
function graphNote(bars: boolean) {
  return state.reason == null
    ? 'Все причины · Нажмите на название справа, чтобы выделить ' +
        (bars ? 'столбик' : 'линию')
    : 'Выделена: ' +
        selectedReasonName.value +
        (bars
          ? '. Повторное нажатие покажет все столбики.'
          : '. Повторное нажатие покажет все линии.');
}

const root = ref<HTMLElement>();
const overallPlot = ref<HTMLElement>();
const reasonsPlot = ref<HTMLElement>();
const problemPlot = ref<HTMLElement>();
const scaleNote = ref('');
let resize: ResizeObserver | undefined;
const chartPoint = '[data-week],[data-reason]';

function pointKey(point: SVGElement) {
  const series = point.closest<SVGElement>('[data-series]')?.dataset.series;
  return JSON.stringify([series, point.dataset.week, point.dataset.reason]);
}

function drawCharts() {
  if (
    !hasReport.value ||
    state.view !== 'overview' ||
    !overallPlot.value ||
    !reasonsPlot.value ||
    !problemPlot.value
  )
    return;
  const context = {
    weeks: weeks.value,
    week: state.week,
    groupName: group.value.name,
    selectedReason: state.reason,
    index: index.value,
    note,
  };
  const plots = [overallPlot.value, reasonsPlot.value, problemPlot.value];
  const active = document.activeElement?.closest<SVGElement>(chartPoint);
  const focusedPlot = active && plots.find((plot) => plot.contains(active));
  const focusedKey = active && focusedPlot ? pointKey(active) : undefined;
  scaleNote.value =
    drawLineChart(
      overallPlot.value,
      [{ ...group.value, color: '#8350c9' }],
      state.overallMetric,
      true,
      context,
    ) ?? '';
  drawLineChart(reasonsPlot.value, reasons.value, state.metric, false, context);
  drawProblemBars(problemPlot.value, reasons.value, state.metric, context);
  if (focusedPlot && focusedKey) {
    [...focusedPlot.querySelectorAll<SVGElement>(chartPoint)]
      .find((point) => pointKey(point) === focusedKey)
      ?.focus({ preventScroll: true });
  }
}
watchEffect(drawCharts, { flush: 'post' });

function activateChart(event: MouseEvent | KeyboardEvent) {
  if (event instanceof KeyboardEvent && !['Enter', ' '].includes(event.key))
    return;
  const point = (event.target as Element).closest<SVGElement>(chartPoint);
  if (!point) return;
  event.preventDefault();
  const { week, reason } = point.dataset;
  if (week != null) selectWeek(week);
  if (reason != null) toggleReason(Number(reason));
}

const status = ref('');
const downloadError = ref('');
const downloading = ref(false);
watch(
  () => [state.view, state.week, state.project, state.group, report.value],
  () => {
    if (!hasReport.value) {
      status.value = '';
      return;
    }
    status.value =
      state.view === 'weekSummary'
        ? state.week + ': ' + weekSummary.value.takeaway
        : project.value.name +
          ' · ' +
          group.value.name +
          ', ' +
          state.week +
          ': ' +
          n(group.value.counts[index.value]) +
          ' обращений, ' +
          rate(proportion(group.value, index.value)) +
          '.';
  },
  { immediate: true },
);
watch(
  () => props.message,
  () => {
    downloadError.value = '';
  },
);

async function download() {
  if (downloading.value) return;
  downloading.value = true;
  downloadError.value = '';
  try {
    const payload = props.customPeriod
      ? { ...report.value, default_weeks: [state.week] }
      : report.value;
    await downloadOfflineReport(
      payload,
      props.sourceName,
      props.sourceSheet ?? '',
    );
    status.value = 'HTML скачан. Его можно открыть без интернета.';
  } catch (error) {
    status.value = error instanceof Error ? error.message : '';
    downloadError.value = 'Не удалось скачать HTML. Попробуйте ещё раз.';
  } finally {
    downloading.value = false;
  }
}

interface ModelContext {
  registerTool(tool: object, options: { signal: AbortSignal }): unknown;
}

const lifecycle = new AbortController();
function registerReportTools() {
  const context = (document as Document & { modelContext?: ModelContext })
    .modelContext;
  if (!context?.registerTool) return;
  window.addEventListener('pagehide', () => lifecycle.abort(), {
    once: true,
    signal: lifecycle.signal,
  });
  const tools = [
    {
      name: 'read_l2_report',
      title: 'Прочитать отчёт L2',
      description:
        'Возвращает недели, итоги продуктов, причины, исходные проценты (1 = 100%) и текущий выбор.',
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true, untrustedContentHint: true },
      execute: () => ({
        view: { ...state },
        weeks: weeks.value,
        products: products.value,
      }),
    },
    {
      name: 'show_l2_report',
      title: 'Открыть разбор продукта',
      description:
        'Меняет выбранную неделю, продукт или представление на странице.',
      inputSchema: {
        type: 'object',
        properties: {
          week: { type: 'string' },
          product: { type: 'string' },
          view: { enum: ['overview', 'matrix'] },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, untrustedContentHint: false },
      execute(input: { week?: string; product?: string; view?: string }) {
        if (
          !input ||
          typeof input !== 'object' ||
          Array.isArray(input) ||
          Object.keys(input).some(
            (key) => !['week', 'product', 'view'].includes(key),
          )
        )
          throw Error('Некорректные параметры');
        if (input.week !== undefined && !weeks.value.includes(input.week))
          throw Error('Неизвестная неделя');
        if (
          input.product !== undefined &&
          !products.value.some((entry) => entry.name === input.product)
        )
          throw Error('Неизвестный проект');
        if (input.view !== undefined && !views.includes(input.view))
          throw Error('Неизвестное представление');
        if (input.week !== undefined) selectWeek(input.week);
        if (input.product !== undefined) chooseProject(input.product);
        if (input.view !== undefined) state.view = input.view as View;
        return { ...state };
      },
    },
  ];
  for (const tool of tools) {
    try {
      void Promise.resolve(
        context.registerTool(tool, { signal: lifecycle.signal }),
      ).catch(() => undefined);
    } catch {
      // Registration is an optional browser capability.
    }
  }
}

onMounted(() => {
  if (root.value && typeof ResizeObserver !== 'undefined') {
    resize = new ResizeObserver(drawCharts);
    resize.observe(root.value);
  }
  registerReportTools();
});
onUnmounted(() => {
  resize?.disconnect();
  lifecycle.abort();
});
defineExpose({ download, downloading, hasReport });
</script>

<template>
  <main ref="root">
    <a id="ld-local-portal" class="ld-back" href="/portal/" :hidden="!mainBack"
      >← На главную</a
    >
    <div
      id="ld-import-message"
      class="import-message"
      :role="downloadError || messageError ? 'alert' : 'status'"
      :data-error="String(Boolean(downloadError || messageError))"
      :hidden="!downloadError && !message"
    >
      {{ downloadError || message }}
    </div>
    <div class="heading">
      <div>
        <div class="eyebrow">ОБРАЩЕНИЯ L2</div>
        <h1 id="page-title">{{ title }}</h1>
      </div>
      <div class="period">
        <div id="ld-period-depth" :hidden="!allowPeriod">
          <label for="ld-date-from">Свои даты</label>{{ ' ' }}
          <input
            id="ld-date-from"
            type="date"
            :value="dateFrom"
            @change="
              emit('update:dateFrom', ($event.target as HTMLInputElement).value)
            "
          />{{ ' ' }} <label for="ld-date-to">—</label>{{ ' ' }}
          <input
            id="ld-date-to"
            type="date"
            :value="dateTo"
            @change="
              emit('update:dateTo', ($event.target as HTMLInputElement).value)
            "
          />
        </div>
        <div>
          <label for="ld-week">Отчётная неделя</label>{{ ' ' }}
          <select
            id="ld-week"
            :value="state.week"
            :disabled="!hasReport"
            @change="changeWeek"
          >
            <option v-for="week in displayWeeks" :key="week" :value="week">
              {{ week }}
            </option>
          </select>
        </div>
      </div>
    </div>
    <p id="ld-empty-report" role="status" :hidden="hasReport">
      Отчёт появится после загрузки данных.
    </p>
    <nav class="report-tabs" aria-label="Листы отчёта" :hidden="!hasReport">
      <button
        type="button"
        data-view="weekSummary"
        :aria-pressed="state.view === 'weekSummary'"
        @click="state.view = 'weekSummary'"
      >
        Краткие итоги
      </button>
      <button
        type="button"
        data-view="overview"
        :aria-pressed="state.view !== 'weekSummary'"
        @click="state.view = 'overview'"
      >
        Динамика
      </button>
    </nav>
    <section
      id="week-summary-view"
      aria-label="Краткие итоги недели"
      :hidden="!hasReport || state.view !== 'weekSummary'"
    >
      <p id="week-takeaway" class="week-takeaway" aria-live="polite">
        {{ weekSummary.takeaway }}
      </p>
      <div id="week-summary-kpis" class="week-summary-kpis">
        <section class="week-pulse">
          <div class="pulse-current">
            <div class="week-stat-label">
              Всего обращений · {{ state.week }}
            </div>
            <div class="pulse-number">
              {{ n(weekSummary.total) }}<span>обращений</span>
            </div>
            <div class="week-stat-context">
              {{ products.length }} проектов · сумма итогов
            </div>
          </div>
          <div class="pulse-previous">
            <div class="week-stat-label">
              {{ previous ? 'Было на ' + previous : 'Прошлая неделя' }}
            </div>
            <strong>{{ n(weekSummary.previous) }}</strong><span
              class="week-stat-context"
              >Тот же состав проектов</span
            >
          </div>
          <div class="pulse-delta">
            <div class="week-stat-label">Изменение за неделю</div>
            <strong :class="trend(weekSummary.change)"
              >{{ signed(weekSummary.change) }}<span> шт.</span></strong
            >
            <span class="delta-badge" :class="trend(weekSummary.change)">{{
              previous
                ? pct(weekSummary.total, weekSummary.previous)
                : 'Нет сравнения'
            }}</span>
          </div>
        </section>
        <section class="week-driver">
          <div class="week-stat-label">Самый заметный сдвиг</div>
          <template v-if="weekSummary.peak">
            <button
              type="button"
              class="week-open"
              :data-project="weekSummary.peak.product.name"
              @click="chooseProject(weekSummary.peak.product.name)"
            >
              {{ weekSummary.peak.product.name
              }}<span aria-hidden="true">↗</span>
            </button>
            <div class="driver-change" :class="trend(weekSummary.peak.change)">
              {{ signed(weekSummary.peak.change) }}{{ ' '
              }}<span>обращений</span>
            </div>
            <div class="week-stat-context">
              {{ n(weekSummary.peak.product.counts[index - 1]) }} →
              {{ n(weekSummary.peak.product.counts[index]) }} ·
              {{
                pct(
                  weekSummary.peak.product.counts[index],
                  weekSummary.peak.product.counts[index - 1],
                )
              }}
            </div>
          </template>
          <p v-else class="week-stat-context">Нет изменений для сравнения</p>
        </section>
      </div>
      <div
        id="week-summary-warning"
        class="week-summary-warning"
        :hidden="!weekSummary.warning"
      >
        {{ weekSummary.warning }}
      </div>
      <div class="week-rankings">
        <section
          v-for="ranking in rankings"
          :key="ranking.id"
          class="week-ranking-panel"
        >
          <div class="week-section-head">
            <h2>{{ ranking.title }}</h2>
          </div>
          <div :id="ranking.id">
            <div
              v-for="{ product, reasons: entries } in ranking.rows"
              :key="product.name"
              class="week-rank"
            >
              <div class="rank-body">
                <div class="rank-top">
                  <button
                    type="button"
                    class="week-open"
                    :data-project="product.name"
                    @click="chooseProject(product.name)"
                  >
                    {{ product.name }}
                  </button>
                </div>
                <div class="rank-groups">
                  <div
                    v-for="{ groupIndex, reason, change } in entries"
                    :key="reason.name"
                    class="rank-group"
                  >
                    <button
                      type="button"
                      class="week-open"
                      :data-group-project="product.name"
                      :data-group="groupIndex"
                      @click="chooseProject(product.name, groupIndex)"
                    >
                      {{ note(reason.name) }}
                    </button>
                    <span class="rank-group-delta" :class="trend(change)"
                      >{{ signed(change)
                      }}<small>{{
                        pct(reason.counts[index], reason.counts[index - 1])
                      }}</small></span
                    >
                  </div>
                </div>
              </div>
            </div>
            <p v-if="!ranking.rows.length" class="ranking-empty">
              {{
                previous
                  ? ranking.direction > 0
                    ? 'Роста нет'
                    : 'Снижения нет'
                  : ''
              }}
            </p>
          </div>
        </section>
      </div>
      <div id="week-summary-table">
        <table class="week-table">
          <thead>
            <tr>
              <th scope="col">Проект</th>
              <th scope="col">{{ previous || 'Ранее' }}, шт.</th>
              <th scope="col">{{ state.week }}, шт.</th>
              <th scope="col">Δ, шт.</th>
              <th scope="col">Δ, %</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="{ product, change } in weekSummary.changes"
              :key="product.name"
            >
              <th scope="row">
                <button
                  type="button"
                  class="week-open"
                  :data-project="product.name"
                  @click="chooseProject(product.name)"
                >
                  {{ product.name }}
                </button>
              </th>
              <td>{{ previous ? n(product.counts[index - 1]) : '—' }}</td>
              <td>{{ n(product.counts[index]) }}</td>
              <td :class="trend(change)">{{ signed(change) }}</td>
              <td>
                {{
                  previous
                    ? pct(product.counts[index], product.counts[index - 1])
                    : '—'
                }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
    <div
      id="dynamics-navigation"
      class="navigation"
      :hidden="!hasReport || state.view === 'weekSummary'"
    >
      <div class="navigation-row">
        <nav id="ld-projects-nav" class="products" aria-label="Проекты">
          <button
            v-for="item in products"
            :key="item.name"
            type="button"
            :data-project="item.name"
            :aria-pressed="
              state.project === item.name && state.view !== 'weekSummary'
            "
            @click="chooseProject(item.name)"
          >
            {{ item.name }}
          </button>
        </nav>
        <button
          class="matrix-toggle"
          data-view="matrix"
          type="button"
          :aria-pressed="state.view === 'matrix'"
          @click="state.view = 'matrix'"
        >
          Все группы
        </button>
        <span class="range">{{ navRange }}</span>
      </div>
      <nav
        id="ld-groups-nav"
        class="products"
        aria-label="Группы проекта"
        :hidden="state.view === 'weekSummary'"
      >
        <button
          v-for="(item, position) in project?.groups"
          :key="position"
          type="button"
          :data-group="position"
          :aria-pressed="state.group === position && state.view === 'overview'"
          @click="chooseProject(state.project, position)"
        >
          {{ item.name }}
        </button>
      </nav>
    </div>
    <div id="overview-view" :hidden="!hasReport || state.view !== 'overview'">
      <section class="panel overview" aria-label="Динамика контура">
        <div id="summary" class="summary">
          <div class="label">Всего по группе · {{ state.week }}</div>
          <div class="headline">
            <strong>{{ n(group.counts[index]) }}</strong><span>обращений</span>
          </div>
          <div class="change" :class="trend(selectedGroupChange)">
            <template v-if="previous"
              ><b
                >{{ signed(selectedGroupChange) }} /
                {{ pct(group.counts[index], group.counts[index - 1]) }}</b
              ><span> к {{ previous }}</span></template
            >
            <template v-else>Первая неделя в исходнике</template>
          </div>
          <div class="rate">
            <strong>{{ rate(proportion(group, index)) }}</strong><span>%</span
            ><em>{{
              previous
                ? pp(proportion(group, index), proportion(group, index - 1))
                : '—'
            }}</em>
          </div>
        </div>
        <div class="overall-chart">
          <div class="chart-header">
            <h2>Динамика контура</h2>
            <div class="segment" aria-label="Показатель контура">
              <button
                v-for="metric in metrics"
                :key="metric"
                type="button"
                :data-overall-metric="metric"
                :aria-pressed="state.overallMetric === metric"
                @click="state.overallMetric = metric"
              >
                {{ metric === 'counts' ? 'Количество' : '%' }}
              </button>
            </div>
          </div>
          <div
            id="overall-plot"
            ref="overallPlot"
            class="plot"
            @click="activateChart"
            @keydown="activateChart"
          ></div>
          <p id="overall-scale-note" class="scale-note">{{ scaleNote }}</p>
        </div>
      </section>
      <section
        v-for="bars in [false, true]"
        :key="String(bars)"
        class="panel reason-panel"
        :aria-label="bars ? 'Разбивка по проблеме' : 'Динамика всех причин'"
      >
        <div class="reason-head">
          <div>
            <h2 :id="bars ? 'problem-title' : 'reasons-title'">
              {{
                bars
                  ? 'Разбивка по проблеме'
                  : 'Что меняется внутри ' + group.name
              }}
            </h2>
            <p :id="bars ? 'problem-subtitle' : 'reasons-subtitle'">
              {{
                reasons.length
                  ? reasons.length +
                    (bars
                      ? ' причин · ' + state.week
                      : ' причин на одном графике')
                  : 'В исходнике нет причин для этой группы'
              }}
            </p>
          </div>
          <div class="segment" aria-label="Показатель причин">
            <button
              v-for="metric in metrics"
              :key="metric"
              type="button"
              :data-metric="metric"
              :aria-pressed="state.metric === metric"
              @click="state.metric = metric"
            >
              {{ metric === 'counts' ? 'Количество' : '%' }}
            </button>
          </div>
        </div>
        <div class="graph-layout">
          <div class="multiline">
            <div
              v-if="bars"
              id="problem-plot"
              :ref="
                (element) => {
                  problemPlot = (element as HTMLElement | null) ?? undefined;
                }
              "
              class="plot"
              @click="activateChart"
              @keydown="activateChart"
            ></div>
            <div
              v-else
              id="reasons-plot"
              :ref="
                (element) => {
                  reasonsPlot = (element as HTMLElement | null) ?? undefined;
                }
              "
              class="plot"
              @click="activateChart"
              @keydown="activateChart"
            ></div>
            <p :id="bars ? 'problem-note' : 'graph-note'" class="graph-note">
              {{ graphNote(bars) }}
            </p>
          </div>
          <div :id="bars ? 'problem-legend' : 'legend'" class="legend">
            <div v-if="reasons.length" class="legend-head">
              <span>Причина</span
              ><span>{{ state.week }}<small>шт. / %</small></span>
              <span
                >{{ previous ? 'Δ к ' + previous : 'Изменение'
                }}<small>шт. / п.п.</small></span
              >
            </div>
            <div v-else class="empty">Нет детализации причин</div>
            <button
              v-for="reason in reasons"
              :key="reason.ri"
              class="legend-row"
              type="button"
              :data-reason="reason.ri"
              :aria-pressed="reason.ri === state.reason"
              :title="reason.name + ' · ' + (reason.type || 'Тип не указан')"
              :aria-label="
                note(reason.name) +
                '. ' +
                state.week +
                ': ' +
                n(reason.counts[index]) +
                ' шт., ' +
                rate(proportion(reason, index)) +
                '. ' +
                (bars ? 'Выделить столбик' : 'Выделить линию')
              "
              @click="toggleReason(reason.ri)"
            >
              <span class="reason-name"
                ><span class="dot" :style="{ '--c': reason.color }"></span
                ><span>{{ note(reason.name) }}</span></span
              >
              <span class="legend-num"
                >{{ n(reason.counts[index])
                }}<small>{{ rate(proportion(reason, index)) }}</small></span
              >
              <span
                class="legend-delta"
                :class="{
                  rise:
                    (delta(reason.counts[index], reason.counts[index - 1]) ??
                      0) > 0,
                }"
                >{{
                  signed(delta(reason.counts[index], reason.counts[index - 1]))
                }}<small>{{
                  previous
                    ? pp(
                        proportion(reason, index),
                        proportion(reason, index - 1),
                      )
                    : '—'
                }}</small></span
              >
            </button>
          </div>
        </div>
        <template v-if="!bars">
          <div id="insight" class="insight" :hidden="!insight">
            <template v-if="insight"
              ><span class="tag">{{ signed(insight.change) }}</span
              ><span>{{ insight.text }}</span></template
            >
          </div>
          <details class="reason-history">
            <summary>Данные по всем неделям</summary>
            <div id="reason-history" class="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Причина</th>
                    <th v-for="week in weeks" :key="week" scope="col">
                      {{ week }}<small>шт. / %</small>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="reason in reasons" :key="reason.ri">
                    <th scope="row">
                      {{ note(reason.name)
                      }}<small>{{ reason.type || 'Тип не указан' }}</small>
                    </th>
                    <td
                      v-for="(week, position) in weeks"
                      :key="week"
                      :class="{ current: position === index }"
                    >
                      <strong>{{ n(reason.counts[position]) }}</strong><small>{{
                        rate(proportion(reason, position))
                      }}</small>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </details>
        </template>
      </section>
      <div
        id="data-warning"
        class="data-warning"
        role="note"
        :hidden="!warning"
      >
        {{ warning }}
      </div>
    </div>
    <section
      id="matrix-view"
      class="panel matrix"
      :hidden="!hasReport || state.view !== 'matrix'"
      aria-label="Сравнение всех продуктов"
    >
      <div class="reason-head">
        <div>
          <h2>Все недели по группам</h2>
          <p>Выберите ячейку, чтобы открыть динамику группы и её причин</p>
        </div>
        <button
          type="button"
          class="secondary"
          data-view="overview"
          @click="state.view = 'overview'"
        >
          К проекту
        </button>
      </div>
      <div id="matrix-summary" class="matrix-summary">
        <span>
          Сумма итогов · {{ state.week }}{{ ' '
          }}<strong>{{ n(matrix.total) }}</strong>
          <small v-if="matrix.priorTotal != null"
            >{{ signed(matrix.total - matrix.priorTotal) }} шт. /
            {{ pct(matrix.total, matrix.priorTotal) }} к {{ previous }}</small
          >
        </span>
        <span
          >Наибольший рост, шт.<strong>{{ matrix.up }}</strong></span
        >
        <span
          >Наибольшее снижение, шт.<strong>{{ matrix.down }}</strong></span
        >
      </div>
      <div id="matrix-content" class="table-scroll">
        <table class="matrix-table">
          <thead>
            <tr>
              <th scope="col">Группа</th>
              <th v-for="week in weeks" :key="week" scope="col">{{ week }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(item, groupIndex) in project?.groups" :key="groupIndex">
              <th scope="row">{{ item.name }}</th>
              <td v-for="(count, position) in item.counts" :key="position">
                <button
                  type="button"
                  :data-matrix-group="groupIndex"
                  :data-matrix-week="weeks[position]"
                  :style="{
                    background:
                      'color-mix(in srgb,#9366c9 ' +
                      (8 + ((count ?? 0) / matrix.max) * 52) +
                      '%,white)',
                  }"
                  :aria-label="
                    item.name +
                    ', ' +
                    weeks[position] +
                    ': ' +
                    n(count) +
                    ' шт., ' +
                    rate(proportion(item, position)) +
                    '. Открыть разбор'
                  "
                  @click="openCell(groupIndex, weeks[position])"
                >
                  <strong>{{ n(count) }}</strong><small>{{
                    rate(proportion(item, position))
                  }}</small>
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="caption">
        Цвет показывает количество. В каждой ячейке — обращения и исходный
        процент.
      </p>
    </section>
    <footer>
      <details class="data-note">
        <summary>Как читать проценты</summary>
        <p>
          «%» — доля обращений группы от суммы обращений всех групп за ту же
          неделю; у причины — её доля внутри своей группы. Данные — трекер
          задач, обращения считаются по неделе создания задачи. Изменение
          процента показано в процентных пунктах (п.п.). Изменение количества в
          % считается отдельно. Прочерк означает отсутствие данных; на графике
          линия на этом месте прерывается.
        </p>
      </details>
      <span id="source-meta">{{ sourceMeta }}</span>
    </footer>
    <div id="ld-status" class="sr-only" aria-live="polite">{{ status }}</div>
  </main>
</template>
