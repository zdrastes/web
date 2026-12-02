export interface ReportSeries {
  name: string;
  counts: (number | null)[];
  rates?: (number | null)[];
}

export interface ReportReason extends ReportSeries {
  type?: string | null;
}

export interface ReportGroup extends ReportSeries {
  reasons: ReportReason[];
}

export interface ReportProduct extends ReportSeries {
  groups: ReportGroup[];
}

export interface ReportData {
  weeks: string[];
  default_weeks?: string[];
  products: ReportProduct[];
  label_notes?: Record<string, string>;
}

export interface ColoredSeries extends ReportReason {
  color: string;
  ri?: number;
}

export type Metric = 'counts' | 'rates';
export type View = 'weekSummary' | 'overview' | 'matrix';

const format = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 });
export const n = (value: number | null | undefined) =>
  value == null ? '—' : format.format(value);
export const signed = (value: number | null) =>
  value == null
    ? '—'
    : Math.abs(value) < 0.05
      ? '0'
      : (value > 0 ? '+' : '−') + n(Math.abs(value));
export const rate = (value: number | null | undefined) =>
  value == null ? '—' : n(value * 100) + '%';
export const delta = (a: number | null, b: number | null) =>
  a == null || b == null ? null : a - b;
export const pct = (a: number | null, b: number | null) =>
  a == null || b == null || b === 0 ? '—' : signed(((a - b) / b) * 100) + '%';
export const pp = (a: number | null, b: number | null) =>
  a == null || b == null ? '—' : signed((a - b) * 100) + ' п.п.';
export const trend = (change: number | null) =>
  (change ?? 0) > 0 ? 'rise' : (change ?? 0) < 0 ? 'fall' : '';
export const proportion = (series: ReportSeries, index: number) =>
  series.rates?.[index] ?? null;

const aliases = new Map([
  [
    'Проверка недоступности маршрутов \\ иные проблемы с маршрутами',
    'Проблемы с маршрутами',
  ],
  ['Все, что связанно со складскими настройками', 'Складские настройки'],
  [
    'Ошибка при добавлении коробки в задание (превышено кол-во лимитов)',
    'Лимит коробок в задании',
  ],
  [
    'Проверить правильность начислений (Тарифы,рассчет пл,норматив)',
    'Проверка начислений',
  ],
  ['Проблемы с формированием QR кода в системе СПОТ', 'QR-код в системе СПОТ'],
  ['Все документы по логистике (ттн,пл,отгрузки)', 'Документы по логистике'],
]);

export function reasonName(data: ReportData, name: string) {
  return data.label_notes?.[name] || aliases.get(name) || name;
}

const palette = [
  '#8350c9',
  '#d3865d',
  '#539b9c',
  '#597ed1',
  '#8892a8',
  '#ac639a',
  '#5292be',
  '#909743',
];

export function sortedReasons(group: ReportGroup, index: number) {
  return group.reasons
    .map((reason, ri) => ({
      ...reason,
      ri,
      color: palette[ri % palette.length],
    }))
    .sort((a, b) => (b.counts[index] ?? -1) - (a.counts[index] ?? -1));
}

export function dataIssues(
  product: ReportProduct,
  weeks: string[],
  index: number,
  details = true,
) {
  const valid = product.groups.filter((group) => group.counts[index] != null);
  const sum = valid.reduce(
    (total, group) => total + (group.counts[index] ?? 0),
    0,
  );
  const issues: string[] = [];
  if (details && product.groups.length && !valid.length) {
    issues.push(weeks[index] + ': детализации по группам нет');
  } else if (valid.length && sum !== product.counts[index]) {
    issues.push(
      weeks[index] +
        ': сумма групп ' +
        n(sum) +
        ', итог проекта ' +
        n(product.counts[index]),
    );
  }
  for (const series of [product, ...product.groups]) {
    const value = proportion(series, index);
    if (value != null && value > 1) {
      issues.push(
        weeks[index] +
          ': ' +
          (series === product ? 'процент проекта' : series.name) +
          ' ' +
          rate(value) +
          ' — выше 100%',
      );
    }
  }
  return issues;
}

export function summarizeWeek(data: ReportData, index: number) {
  const { products, weeks } = data;
  const week = weeks[index];
  const prior = weeks[index - 1];
  const total = products.reduce(
    (sum, product) => sum + (product.counts[index] ?? 0),
    0,
  );
  const previous = prior
    ? products.reduce(
        (sum, product) => sum + (product.counts[index - 1] ?? 0),
        0,
      )
    : null;
  const change = delta(total, previous);
  const changes = products.map((product) => ({
    product,
    change: prior
      ? delta(product.counts[index], product.counts[index - 1])
      : null,
  }));
  const peaks = changes
    .filter((entry) => entry.change != null && entry.change !== 0)
    .sort((a, b) => Math.abs(b.change ?? 0) - Math.abs(a.change ?? 0));
  const peak = peaks[0];
  const driver =
    change === 0
      ? peak
      : peaks.find((entry) => (change ?? 0) * (entry.change ?? 0) > 0);
  let takeaway = `Для ${week} нет предыдущей недели в исходнике — сравнение недоступно.`;
  if (change != null) {
    takeaway =
      change === 0
        ? 'Общее количество обращений не изменилось.'
        : `Обращения ${change > 0 ? 'выросли' : 'снизились'} на ${n(Math.abs(change))}${previous === 0 ? '' : ' (' + pct(total, previous) + ')'}.`;
    if (
      !products.every(
        (product) =>
          product.counts[index] != null && product.counts[index - 1] != null,
      )
    ) {
      takeaway =
        'Сравнение неполное: для части проектов нет данных за текущую или прошлую неделю.';
    } else if (driver) {
      takeaway += ` ${change === 0 ? 'Самый заметный сдвиг' : change > 0 ? 'Основной рост' : 'Основное снижение'} — ${driver.product.name}: ${signed(driver.change)}; остальные проекты суммарно ${signed(change - (driver.change ?? 0))}.`;
    }
  }
  const issues = products.flatMap((product) =>
    [index - 1, index]
      .filter((i) => i >= 0)
      .flatMap((i) =>
        dataIssues(product, weeks, i, false).map(
          (issue) => product.name + ' · ' + issue,
        ),
      ),
  );
  return {
    takeaway,
    warning: issues.length
      ? issues.join('. ') + '. Итоги и проценты показаны как есть.'
      : '',
    prior,
    total,
    previous,
    change,
    peak,
    changes: changes.sort((a, b) => (b.change ?? 0) - (a.change ?? 0)),
  };
}

export function rankChanges(
  products: ReportProduct[],
  index: number,
  direction: number,
) {
  if (index <= 0) return [];
  return products
    .map((product) => ({
      product,
      reasons: product.groups
        .flatMap((group, groupIndex) =>
          group.reasons.map((reason) => ({
            groupIndex,
            reason,
            change: delta(reason.counts[index], reason.counts[index - 1]) ?? 0,
          })),
        )
        .filter((entry) => direction * entry.change > 0)
        .sort((a, b) => direction * (b.change - a.change))
        .filter(
          (entry, position, all) =>
            all.findIndex(
              (other) => other.reason.name === entry.reason.name,
            ) === position,
        )
        .slice(0, 2),
    }))
    .filter((row) => row.reasons.length)
    .sort((a, b) => direction * (b.reasons[0].change - a.reasons[0].change));
}
