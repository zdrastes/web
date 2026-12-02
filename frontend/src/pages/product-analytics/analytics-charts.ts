import { n, proportion, rate } from './analytics-report';
import type { ColoredSeries, Metric } from './analytics-report';

const NS = 'http://www.w3.org/2000/svg';
function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number> = {},
  text?: string,
) {
  const el = document.createElementNS(NS, tag);
  Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, String(v)));
  if (text !== undefined) el.textContent = text;
  return el;
}
function scale(max: number) {
  const rough = Math.max(max, 1) / 3,
    magnitude = 10 ** Math.floor(Math.log10(rough)),
    step =
      [1, 2, 2.5, 5, 10].map((x) => x * magnitude).find((x) => x >= rough) ??
      10 * magnitude;
  return {
    step,
    max: Math.ceil(Math.max(max, 1) / step) * step,
  };
}
export interface ChartContext {
  weeks: string[];
  week: string;
  index: number;
  groupName: string;
  selectedReason: number | null;
  note: (name: string) => string;
}

const values = (series: ColoredSeries, metric: Metric, weeks: string[]) =>
  metric === 'rates'
    ? weeks.map((_, index) => {
        const value = proportion(series, index);
        return value == null ? null : value * 100;
      })
    : series.counts;

function emptyChart(host: HTMLElement) {
  const message = document.createElement('div');
  message.className = 'empty';
  message.textContent = 'Нет данных для этого показателя';
  host.replaceChildren(message);
}

export function drawLineChart(
  host: HTMLElement,
  items: ColoredSeries[],
  metric: Metric,
  compact: boolean,
  context: ChartContext,
) {
  const { weeks, index, groupName, selectedReason, note } = context;
  if (host.closest('[hidden]')) return;
  const w = Math.floor(host.getBoundingClientRect().width);
  if (w < 100) return;
  const series = items.map((r) => ({
      ...r,
      values: values(r, metric, weeks),
    })),
    all = series.flatMap((r) => r.values).filter((v): v is number => v != null);
  if (!all.length) {
    emptyChart(host);
    return;
  }
  const h = compact ? 252 : 300,
    pad = {
      left: metric === 'rates' ? 56 : 46,
      right: 22,
      top: 32,
      bottom: 30,
    };
  const lo = Math.min(...all),
    hi = Math.max(...all),
    spread = Math.max(hi - lo, metric === 'rates' ? 1 : 5);
  let lower = compact && hi !== lo ? Math.max(0, lo - spread * 0.18) : 0,
    upper = compact && hi !== lo ? hi + spread * 0.18 : scale(hi).max,
    step = scale(hi).step;
  if (compact && hi !== lo) {
    const rough = (upper - lower) / 6,
      magnitude = 10 ** Math.floor(Math.log10(rough));
    step =
      magnitude * (rough / magnitude < 2 ? 1 : rough / magnitude < 5 ? 2.5 : 5);
    lower = Math.max(0, Math.floor(lower / step) * step);
    upper = Math.ceil(upper / step) * step;
  }
  const x = (j: number) =>
      weeks.length === 1
        ? (w + pad.left - pad.right) / 2
        : pad.left + (j * (w - pad.left - pad.right)) / (weeks.length - 1),
    y = (v: number) =>
      pad.top +
      (1 - (v - lower) / (upper - lower)) * (h - pad.top - pad.bottom);

  const svg = svgEl('svg', {
    viewBox: `0 0 ${w} ${h}`,
    width: '100%',
    height: h,
    role: 'img',
    'aria-label':
      (compact ? 'Динамика группы ' : 'Причины обращений ') +
      groupName +
      ', ' +
      (metric === 'rates' ? '%' : 'количество'),
  });
  svg.append(
    svgEl(
      'desc',
      {},
      series
        .map(
          (r) =>
            note(r.name) +
            ': ' +
            r.values
              .map(
                (v, i) =>
                  weeks[i] +
                  ' ' +
                  n(v) +
                  (v == null ? '' : metric === 'rates' ? '%' : ' шт.'),
              )
              .join(', '),
        )
        .join('; '),
    ),
  );
  const band = Math.min(
    38,
    (w - pad.left - pad.right) / Math.max(1, weeks.length),
  );
  svg.append(
    svgEl('rect', {
      x: Math.max(pad.left - 15, x(index) - band / 2),
      y: 7,
      width: band,
      height: h - 20,
      fill: '#7939cd',
      opacity: 0.04,
      rx: 7,
    }),
  );
  for (let tick = 0; tick <= Math.round((upper - lower) / step); tick++) {
    const v = lower + tick * step;
    svg.append(
      svgEl('line', {
        x1: pad.left,
        x2: w - pad.right,
        y1: y(v),
        y2: y(v),
        stroke: '#eeebf3',
      }),
    );
    svg.append(
      svgEl(
        'text',
        {
          x: pad.left - 9,
          y: y(v) + 4,
          'text-anchor': 'end',
          class: 'axis-tick',
        },
        n(v) + (metric === 'rates' ? '%' : ''),
      ),
    );
  }
  const stride = Math.max(
      1,
      Math.ceil(weeks.length / Math.max(2, Math.floor(w / 80))),
    ),
    selected = new Set([0, weeks.length - 1, index]);
  for (let j = 0; j < weeks.length; j += stride)
    if ([...selected].every((k) => Math.abs(x(k) - x(j)) >= 55))
      selected.add(j);
  for (const j of [0, weeks.length - 1])
    if (j !== index && Math.abs(x(j) - x(index)) < 48) selected.delete(j);
  weeks.forEach((week, j) => {
    if (selected.has(j))
      svg.append(
        svgEl(
          'text',
          {
            x: x(j),
            y: h - 3,
            'text-anchor':
              j === 0 ? 'start' : j === weeks.length - 1 ? 'end' : 'middle',
            class: j === index ? 'active-week' : '',
          },
          week,
        ),
      );
  });
  const ordered = [...series].sort(
      (a, b) =>
        Number(a.ri === selectedReason) - Number(b.ri === selectedReason),
    ),
    candidates: {
      cx: number;
      cy: number;
      j: number;
      r: (typeof series)[number];
      priority: number;
    }[] = [];
  for (const r of ordered) {
    let path = '',
      open = false;
    const points: [number, number, number][] = [];
    r.values.forEach((v, j) => {
      if (v == null) {
        open = false;
        return;
      }
      path += (open ? ' L ' : ' M ') + x(j) + ' ' + y(v);
      points.push([x(j), y(v), j]);
      open = true;
    });
    const g = svgEl('g', {
      'data-series': r.ri ?? 'product',
      opacity:
        !compact && selectedReason != null && r.ri !== selectedReason
          ? 0.17
          : 1,
    });
    g.append(
      svgEl('path', {
        d: path,
        fill: 'none',
        stroke: r.color,
        'stroke-width': compact ? 3 : 2.2,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      }),
    );
    const indices = points.map((point) => point[2]),
      peak = indices.reduce<number | undefined>(
        (best, j) =>
          best == null ||
          (r.values[j] ?? -Infinity) > (r.values[best] ?? -Infinity)
            ? j
            : best,
        undefined,
      );
    const chosen = compact
      ? selected
      : new Set([
          indices.at(-1),
          peak,
          indices[(r.ri ?? 0) % Math.max(1, indices.length - 1)],
        ]);
    for (const [cx, cy, j] of points) {
      const group = svgEl('g', {
        'data-week': weeks[j],
        role: 'button',
        tabindex: 0,
        'aria-label': `${note(r.name)}, ${weeks[j]}: ${n(r.counts[j])} шт., ${rate(proportion(r, j))}. Выбрать неделю`,
      });
      group.append(
        svgEl(
          'title',
          {},
          `${note(r.name)} · ${weeks[j]}\n${n(r.counts[j])} шт. · ${rate(proportion(r, j))}`,
        ),
      );
      group.append(
        svgEl('circle', {
          cx,
          cy,
          r: 10,
          fill: 'transparent',
        }),
      );
      group.append(
        svgEl('circle', {
          cx,
          cy,
          r: compact ? 4 : j === index ? 3.7 : 2.8,
          fill: compact && j === index ? r.color : 'white',
          stroke: r.color,
          'stroke-width': 1.7,
        }),
      );
      g.append(group);
      if (
        chosen.has(j) &&
        (compact || selectedReason == null || r.ri === selectedReason)
      )
        candidates.push({
          cx,
          cy,
          j,
          r,
          priority: compact ? 10 : j === index ? 6 : j === peak ? 4 : 2,
        });
    }
    svg.append(g);
  }
  host.replaceChildren(svg);
  const occupied: Pick<DOMRect, 'x' | 'y' | 'width' | 'height'>[] = [
    ...svg.querySelectorAll<SVGGraphicsElement>('.axis-tick,.active-week'),
  ].map((el) => el.getBBox());
  for (const point of candidates.sort((a, b) => b.priority - a.priority)) {
    const { cx, cy, j, r } = point,
      text = svgEl(
        'text',
        {
          'text-anchor':
            j === 0 ? 'start' : j === weeks.length - 1 ? 'end' : 'middle',
          class: 'value-label',
          style: `fill:${compact ? '#292930' : r.color}`,
        },
        n(r.values[j]) + (metric === 'rates' ? '%' : ''),
      );
    text.setAttribute('paint-order', 'stroke');
    text.setAttribute('stroke', 'white');
    text.setAttribute('stroke-width', '5');
    text.setAttribute('stroke-linejoin', 'round');
    svg.append(text);
    let placed = false;
    for (const [dx, dy] of [
      [0, -12],
      [0, 22],
      [-14, -12],
      [14, 22],
      [0, -27],
      [0, 36],
    ]) {
      text.setAttribute('x', String(cx + dx));
      text.setAttribute('y', String(cy + dy));
      const b = text.getBBox(),
        box = {
          x: b.x - 4,
          y: b.y - 3,
          width: b.width + 8,
          height: b.height + 6,
        };
      if (
        box.x < pad.left - 3 ||
        box.x + box.width > w - 3 ||
        box.y < 4 ||
        box.y + box.height > h - pad.bottom + 4
      )
        continue;
      if (
        occupied.some(
          (a) =>
            box.x < a.x + a.width &&
            box.x + box.width > a.x &&
            box.y < a.y + a.height &&
            box.y + box.height > a.y,
        )
      )
        continue;
      occupied.push(box);
      if (Math.abs(dy) > 16) {
        const leader = svgEl('line', {
          x1: cx,
          y1: cy + (dy > 0 ? 5 : -5),
          x2: cx + dx,
          y2: dy > 0 ? b.y - 2 : b.y + b.height + 2,
          stroke: r.color,
          'stroke-width': 1,
          opacity: 0.5,
        });
        svg.insertBefore(leader, text);
      }
      placed = true;
      break;
    }
    if (!placed) text.remove();
  }
  return compact
    ? `${metric === 'rates' ? 'Процент' : 'Обращения, шт.'} · ${lower > 0 ? 'шкала приближена, не от нуля' : 'шкала от нуля'} · точка = неделя`
    : undefined;
}

function trimLabel(text: string, limit = 24) {
  return text.length > limit ? text.slice(0, limit - 1) + '…' : text;
}
export function drawProblemBars(
  host: HTMLElement,
  items: ColoredSeries[],
  metric: Metric,
  context: ChartContext,
) {
  const { weeks, week, index, groupName, selectedReason, note } = context;
  if (host.closest('[hidden]')) return;
  const w = Math.floor(host.getBoundingClientRect().width);
  if (w < 100) return;
  const i = index,
    rows = items
      .map((r) => ({
        r,
        v: values(r, metric, weeks)[i],
      }))
      .filter((x): x is { r: ColoredSeries; v: number } => x.v != null)
      .sort((a, b) => b.v - a.v);
  if (!rows.length) {
    emptyChart(host);
    return;
  }
  const h = 300,
    pad = {
      left: 12,
      right: 66,
      top: 10,
      bottom: 10,
    },
    labelW = Math.min(190, Math.max(110, w * 0.24)),
    trackX = pad.left + labelW,
    trackW = w - pad.right - trackX,
    rowH = Math.min(46, (h - pad.top - pad.bottom) / rows.length),
    barH = Math.max(1, Math.min(18, rowH - 8)),
    hi = Math.max(...rows.map((x) => x.v));
  const svg = svgEl('svg', {
    viewBox: `0 0 ${w} ${h}`,
    width: '100%',
    height: h,
    role: 'img',
    'aria-label':
      'Разбивка по проблеме ' +
      groupName +
      ', ' +
      (metric === 'rates' ? '%' : 'количество') +
      ' за ' +
      week,
  });
  svg.append(
    svgEl(
      'desc',
      {},
      rows
        .map(
          (x) =>
            note(x.r.name) +
            ': ' +
            n(x.v) +
            (metric === 'rates' ? '%' : ' шт.') +
            ' · ' +
            week,
        )
        .join('; '),
    ),
  );
  rows.forEach((x, k) => {
    const cy = pad.top + k * rowH + rowH / 2,
      bw = hi > 0 ? Math.max(3, (trackW * x.v) / hi) : 3,
      g = svgEl('g', {
        'data-reason': x.r.ri ?? '',
        role: 'button',
        tabindex: 0,
        opacity: selectedReason != null && x.r.ri !== selectedReason ? 0.35 : 1,
        'aria-label': `${note(x.r.name)}: ${n(x.v)}${metric === 'rates' ? '%' : ' шт.'} за ${week}. Выделить столбик`,
      });
    g.append(
      svgEl(
        'title',
        {},
        `${note(x.r.name)} · ${week}\n${n(x.r.counts[i])} шт. · ${rate(proportion(x.r, i))}`,
      ),
    );
    const name = svgEl(
      'text',
      {
        x: trackX - 10,
        y: cy + 4,
        'text-anchor': 'end',
        class: 'bar-label',
      },
      trimLabel(note(x.r.name)),
    );
    name.setAttribute('paint-order', 'stroke');
    name.setAttribute('stroke', 'white');
    name.setAttribute('stroke-width', '4');
    name.setAttribute('stroke-linejoin', 'round');
    g.append(name);
    g.append(
      svgEl('rect', {
        x: trackX,
        y: cy - barH / 2,
        width: trackW,
        height: barH,
        rx: barH / 2,
        fill: '#f1eef6',
      }),
    );
    g.append(
      svgEl('rect', {
        x: trackX,
        y: cy - barH / 2,
        width: bw,
        height: barH,
        rx: barH / 2,
        fill: x.r.color,
      }),
    );
    g.append(
      svgEl(
        'text',
        {
          x: trackX + trackW + 8,
          y: cy + 4,
          class: 'bar-value',
        },
        n(x.v) + (metric === 'rates' ? '%' : ''),
      ),
    );
    svg.append(g);
  });
  host.replaceChildren(svg);
}
