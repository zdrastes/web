import { computed, nextTick, onMounted, onUnmounted, reactive, ref } from 'vue';

type Shift = 'early' | 'day' | 'late' | 'off' | 'unset' | 'vacation';
type Vacation = { id: string; person: number; start: string; end: string };
type Report = { id: string; person: number; title: string; date: string };
type Request = {
  id?: string;
  from: number;
  fromDate: string;
  to: number;
  date: string;
  type: Shift;
};
type Schedule = {
  shifts: Record<string, Shift>;
  vacations: Vacation[];
  reports: Report[];
  requests: Request[];
};
type EditorItem = Partial<Vacation & Report> & { type?: Shift };
type EditorKind = 'shift' | 'vacation' | 'report';
type Edit =
  | { kind: EditorKind; item: EditorItem }
  | { kind: 'request'; request: Request; incoming: boolean };
type Field = {
  name: string;
  label: string;
  value: string | number;
  type: string;
  options?: [string | number, string][];
};

export function useEmployeeWorkspace() {
  const people = ref<{ name: string }[]>([]);
  const ready = ref(false);
  const editor = ref<HTMLDialogElement>();
  const help = ref<HTMLDialogElement>();
  const heading = ref<HTMLElement>();
  const personalDays = ref<HTMLOListElement>();
  const actions = ref<HTMLElement>();
  const bell = ref<HTMLButtonElement>();
  const accountButton = ref<HTMLButtonElement>();
  const accountPanel = ref<HTMLElement>();
  const accountOpen = ref(false);
  const noticeOpen = ref(false);
  const status = ref('');
  const editorError = ref('');
  const edit = ref<Edit>();
  const fields = ref<Field[]>([]);
  const data = ref<Schedule>({
    shifts: {},
    requests: [],
    vacations: [],
    reports: [],
  });
  const read = ref(new Set<string>());
  let key = '';
  let readKey = '';

  onMounted(async () => {
    document.addEventListener('click', dismissPanels);
    document.addEventListener('keydown', handleEscape);
    const me = await fetch('/api/me')
      .then((response) => response.json())
      .catch(() => null);
    if (!active) return;
    if (!me?.username) {
      location.replace('/');
      return;
    }
    people.value = [{ name: me.display_name || me.username }];
    key = 'supporthub.employee.v1:' + me.username;
    readKey = key + '.notice-read';
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
      if (
        saved?.shifts &&
        Array.isArray(saved.vacations) &&
        Array.isArray(saved.reports)
      ) {
        data.value = { ...saved, requests: saved.requests ?? [] };
      }
    } catch {
      // Start with an empty schedule if storage is unavailable or invalid.
    }
    try {
      read.value = new Set(JSON.parse(localStorage.getItem(readKey) ?? '[]'));
    } catch {
      // Keep notifications unread if their stored state is unavailable.
    }
    ready.value = true;
  });
  let active = true;
  onUnmounted(() => {
    active = false;
    document.removeEventListener('click', dismissPanels);
    document.removeEventListener('keydown', handleEscape);
  });

  function dismissPanels(event: MouseEvent) {
    if (!(event.target instanceof Node)) return;
    if (!actions.value?.contains(event.target)) noticeOpen.value = false;
    if (
      !accountPanel.value?.contains(event.target) &&
      !accountButton.value?.contains(event.target)
    ) {
      accountOpen.value = false;
    }
  }

  function handleEscape(event: KeyboardEvent) {
    if (event.key !== 'Escape') return;
    if (noticeOpen.value) {
      noticeOpen.value = false;
      bell.value?.focus();
    }
    if (accountOpen.value) {
      accountOpen.value = false;
      accountButton.value?.focus();
    }
  }

  async function logout() {
    try {
      const response = await fetch('/auth/logout', { method: 'POST' });
      if (!response.ok && response.status !== 401) throw Error('Logout failed');
      const { logout_url: logoutUrl } = await response.json();
      location.replace(logoutUrl || '/');
    } catch {
      status.value = 'Не удалось выйти. Повторите попытку.';
    }
  }

  const shifts: Record<Shift, { label: string; time: string; hours: number }> =
    {
      early: { label: 'Утренняя', time: '08:00–17:00', hours: 8 },
      day: { label: 'Дневная', time: '09:00–18:00', hours: 8 },
      late: { label: 'Вечерняя', time: '12:00–21:00', hours: 8 },
      unset: { label: 'Не запланировано', time: '', hours: 0 },
      off: { label: 'Выходной', time: '', hours: 0 },
      vacation: { label: 'Отпуск', time: '', hours: 0 },
    };

  const moscowDate = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Moscow',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const today = new Date(moscowDate.format(new Date()) + 'T00:00:00Z');
  const dayMs = 86400000;
  const monday = today.getTime() - ((today.getUTCDay() + 6) % 7) * dayMs;
  const weekday = new Intl.DateTimeFormat('ru-RU', {
    weekday: 'short',
    timeZone: 'UTC',
  });
  const dateNumber = new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
  const fullDate = new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

  const iso = (date: Date) => date.toISOString().slice(0, 10);
  const parse = (value: string) => new Date(value + 'T00:00:00Z');
  const relative = (days: number) => iso(new Date(+today + days * dayMs));

  const requestAt = (person: number, date: string) =>
    data.value.requests.find(
      (request) =>
        (request.from === person && request.fromDate === date) ||
        (request.to === person && request.date === date),
    );
  const shiftKey = (person: number, date: string) => person + '/' + date;
  const scheduled = (person: number, date: string) =>
    data.value.shifts[shiftKey(person, date)] ?? 'unset';
  const onVacation = (person: number, date: string) =>
    data.value.vacations.some(
      (item) =>
        item.person === person && item.start <= date && item.end >= date,
    );
  const displayed = (person: number, date: string) =>
    onVacation(person, date) ? 'vacation' : scheduled(person, date);

  function nextShift() {
    const clock = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Moscow',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(new Date());
    for (let offset = 0; offset < 366; offset += 1) {
      const date = relative(offset);
      const shift = shifts[displayed(view.person, date)];
      if (shift.hours && (offset || shift.time.split('–')[1] > clock))
        return { date, shift };
    }
    return null;
  }

  function submitEditor(event: SubmitEvent) {
    if (!edit.value || edit.value.kind === 'request') return;
    const { kind, item } = edit.value;
    const values = Object.fromEntries(
      new FormData(event.currentTarget as HTMLFormElement),
    ) as Record<string, string>;
    const person = Number(values.person);
    const fail = (message: string) => {
      editorError.value = message;
    };
    if (kind === 'shift') {
      const source = shiftKey(item.person!, item.date!);
      const target = shiftKey(person, values.date);
      if (onVacation(person, values.date))
        return fail(
          'Сотрудник в отпуске в эту дату. Выберите другого коллегу или дату.',
        );
      if (person !== item.person && shifts[item.type ?? 'unset'].hours) {
        if (requestAt(person, values.date))
          return fail('На этот день у сотрудника уже есть заявка на подмену.');
        const request = {
          id: crypto.randomUUID(),
          from: item.person!,
          fromDate: item.date!,
          to: person,
          date: values.date,
          type: values.type as Shift,
        };
        view.week = Math.floor((+parse(values.date) - monday) / (7 * dayMs));
        save(
          { ...data.value, requests: [...data.value.requests, request] },
          'Заявка создана. Ждём подтверждения от сотрудника: ' +
            people.value[person].name +
            '.',
        );
        return;
      }
      if (source !== target && shifts[scheduled(person, values.date)].hours) {
        return fail(
          'На эту дату у сотрудника уже есть смена. Выберите другого коллегу или дату.',
        );
      }
      const planned = { ...data.value.shifts, [target]: values.type as Shift };
      if (source !== target && shifts[item.type ?? 'unset'].hours)
        planned[source] = 'off';
      view.week = Math.floor((+parse(values.date) - monday) / (7 * dayMs));
      save({ ...data.value, shifts: planned }, 'Смена сохранена.');
      return;
    }
    const id =
      item.id ?? globalThis.crypto?.randomUUID?.() ?? String(Date.now());
    if (kind === 'vacation') {
      const { start, end } = values;
      if (start > end)
        return fail('Последний день отпуска должен быть не раньше первого.');
      const other = data.value.vacations.filter((entry) => entry.id !== id);
      if (
        other.some(
          (entry) =>
            entry.person === person && entry.start <= end && entry.end >= start,
        )
      ) {
        return fail(
          'У сотрудника уже есть отпуск, пересекающийся с этими датами.',
        );
      }
      save(
        { ...data.value, vacations: [...other, { id, person, start, end }] },
        'Отпуск сохранён.',
      );
    } else {
      const title = values.title.trim();
      if (!title) return fail('Укажите название отчёта.');
      save(
        {
          ...data.value,
          reports: [
            ...data.value.reports.filter((entry) => entry.id !== id),
            { id, person, title, date: values.date },
          ],
        },
        'Отчёт сохранён.',
      );
    }
  }
  function removeEditor() {
    if (!edit.value) return;
    const { kind } = edit.value;
    if (kind === 'request') {
      const { request, incoming } = edit.value;
      if (!incoming)
        save(
          {
            ...data.value,
            requests: data.value.requests.filter((entry) => entry !== request),
          },
          'Заявка отменена.',
        );
      return;
    }
    const { item } = edit.value;
    if (kind === 'shift') {
      save(
        {
          ...data.value,
          shifts: {
            ...data.value.shifts,
            [shiftKey(item.person!, item.date!)]: 'off',
          },
        },
        'Смена снята.',
      );
    } else {
      const list = kind === 'vacation' ? 'vacations' : 'reports';
      save(
        {
          ...data.value,
          [list]: data.value[list].filter((entry) => entry.id !== item.id),
        },
        'Запись удалена.',
      );
    }
  }

  const view = reactive({ week: 0, person: 0, page: 'personal' });
  const filters = reactive({
    team: '',
    vacation: '',
    vacationPeriod: '',
    report: '',
    reportPeriod: '',
    search: '',
  });
  const agendaOffset = ref(0);
  const readableDay = new Intl.DateTimeFormat('ru-RU', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });
  const weekDates = computed(() =>
    Array.from(
      { length: 7 },
      (_, i) => new Date(monday + (view.week * 7 + i) * dayMs),
    ),
  );
  const weekLabel = computed(() =>
    fullDate.formatRange(weekDates.value[0], weekDates.value[6]),
  );
  const jumpDate = computed(() =>
    iso(view.week === 0 ? today : weekDates.value[0]),
  );
  const types = computed(() =>
    weekDates.value.map((date) => displayed(view.person, iso(date))),
  );
  const workingDays = computed(
    () => types.value.filter((type) => shifts[type].hours).length,
  );
  const hours = computed(() =>
    types.value.reduce((sum, type) => sum + shifts[type].hours, 0),
  );
  const daysOff = computed(
    () => types.value.filter((type) => type === 'off').length,
  );
  const team = computed(() =>
    people.value
      .map((person, index) => ({ person, index }))
      .filter(({ index }) => !filters.team || filters.team === String(index)),
  );
  const currentName = computed(() => people.value[view.person]?.name ?? '');
  const initials = computed(() =>
    currentName.value
      .split(/\s+/)
      .map((part) => part[0])
      .slice(0, 2)
      .join(''),
  );
  const next = computed(nextShift);
  const upcomingReports = computed(() =>
    data.value.reports
      .filter((item) => item.person === view.person && item.date >= iso(today))
      .sort((a, b) => a.date.localeCompare(b.date)),
  );

  function shiftLabel(person: number, date: string) {
    const pending = pendingLabel(person, date);
    return (
      people.value[person].name +
      ', ' +
      fullDate.format(parse(date)) +
      ': ' +
      shifts[displayed(person, date)].label +
      '. Изменить смену' +
      (pending ? '. ' + pending : '')
    );
  }

  function pendingLabel(person: number, date: string) {
    const request = requestAt(person, date);
    if (!request) return '';
    return request.to === person
      ? 'Ждём вашего подтверждения'
      : 'Ждём подтверждения от сотрудника';
  }

  function listEntries(kind: 'vacation' | 'report') {
    const vacation = kind === 'vacation';
    const items = vacation ? data.value.vacations : data.value.reports;
    const period = vacation ? filters.vacationPeriod : filters.reportPeriod;
    const search = vacation
      ? ''
      : filters.search.trim().toLocaleLowerCase('ru');
    return items
      .filter(
        (item) =>
          (!filters[kind] || filters[kind] === String(item.person)) &&
          (!period ||
            ('end' in item ? item.end : item.date) < iso(today) ===
              (period === 'past')) &&
          (!search ||
            ('title' in item &&
              item.title.toLocaleLowerCase('ru').includes(search))),
      )
      .sort((a, b) =>
        ('start' in a ? a.start : a.date).localeCompare(
          'start' in b ? b.start : b.date,
        ),
      )
      .map((item) => ({
        item,
        title: 'title' in item ? item.title : people.value[item.person]?.name,
        dates:
          'start' in item
            ? fullDate.formatRange(parse(item.start), parse(item.end))
            : fullDate.format(parse(item.date)) +
              ' · ' +
              people.value[item.person]?.name,
      }));
  }
  const vacations = computed(() => listEntries('vacation'));
  const reports = computed(() => listEntries('report'));

  function save(schedule: Schedule, message: string) {
    let stored = true;
    try {
      localStorage.setItem(key, JSON.stringify(schedule));
    } catch {
      stored = false;
    }
    data.value = schedule;
    editor.value?.close();
    status.value = stored
      ? message
      : message + ' Изменения действуют до перезагрузки.';
  }

  const editorTitle = ref('');
  const editorCaption = ref('');
  const editorPending = ref('');
  const showRemove = ref(false);

  function openEditor(kind: EditorKind, item: EditorItem) {
    edit.value = { kind, item };
    editorError.value = '';
    editorCaption.value = '';
    editorPending.value = '';
    fields.value = [];
    const personOptions: Field['options'] = people.value.map(
      ({ name }, index) => [index, name],
    );
    function field(
      name: string,
      label: string,
      value: string | number,
      type: string,
      options?: Field['options'],
    ) {
      fields.value.push({ name, label, value, type, options });
    }
    const request =
      kind === 'shift' ? requestAt(item.person!, item.date!) : undefined;
    const assigned = Boolean(shifts[item.type ?? 'unset'].hours);
    showRemove.value = kind === 'shift' ? assigned : Boolean(item.id);
    if (request) {
      const incoming = request.to === item.person;
      edit.value = { kind: 'request', request, incoming };
      editorTitle.value = incoming ? 'Входящая подмена' : 'Заявка на подмену';
      editorCaption.value =
        people.value[request.from]?.name +
        ' → ' +
        people.value[request.to]?.name +
        ' · ' +
        fullDate.format(parse(request.date)) +
        ' · ' +
        shifts[request.type].time;
      editorPending.value = incoming
        ? 'Ждём вашего подтверждения. Подтверждение пока недоступно.'
        : 'Ждём подтверждения от сотрудника. До подтверждения график не изменится.';
      showRemove.value = !incoming;
    } else if (kind === 'shift') {
      editorTitle.value = assigned
        ? 'Изменить или передать смену'
        : 'Назначить смену';
      editorCaption.value =
        'При передаче создаётся заявка. До подтверждения назначение останется в графике.';
      const availableTypes: Shift[] = ['early', 'day', 'late'];
      field(
        'type',
        'Смена',
        assigned ? item.type! : 'day',
        '',
        availableTypes.map((type) => [
          type,
          shifts[type].label + ' · ' + shifts[type].time,
        ]),
      );
      field('date', 'Дата смены', item.date!, 'date');
      field(
        'person',
        assigned ? 'Кто работает или подменит' : 'Кто работает',
        item.person!,
        '',
        personOptions,
      );
    } else if (kind === 'vacation') {
      editorTitle.value = 'Отпуск сотрудника';
      field(
        'person',
        'Сотрудник',
        item.person ?? view.person,
        '',
        personOptions,
      );
      field('start', 'Первый день отпуска', item.start ?? iso(today), 'date');
      field('end', 'Последний день отпуска', item.end ?? iso(today), 'date');
    } else {
      editorTitle.value = 'Отчёт сотрудника';
      field('title', 'Название отчёта', item.title ?? '', 'text');
      field(
        'person',
        'Ответственный',
        item.person ?? view.person,
        '',
        personOptions,
      );
      field('date', 'Дата сдачи', item.date ?? iso(today), 'date');
    }
    void nextTick(() => editor.value?.showModal());
  }

  function openShift(person: number, date: string) {
    openEditor('shift', { person, date, type: scheduled(person, date) });
  }

  function jumpTo(date: string) {
    if (date) view.week = Math.floor((+parse(date) - monday) / (7 * dayMs));
  }

  function changeJumpDate(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    if (!input.value) return;
    jumpTo(input.value);
    input.value = jumpDate.value;
  }

  function openNext() {
    const upcoming = nextShift();
    if (!upcoming) return;
    const { date } = upcoming;
    view.page = 'personal';
    jumpTo(date);
    const index = (parse(date).getUTCDay() + 6) % 7;
    void nextTick(() =>
      personalDays.value?.children[index]?.querySelector('button')?.focus(),
    );
  }

  function openUpcoming() {
    view.page = 'report';
    filters.report = String(view.person);
    filters.reportPeriod = 'upcoming';
    filters.search = '';
    heading.value?.focus();
  }

  function openHelpSection(page: string) {
    view.page = page;
    help.value?.close();
    requestAnimationFrame(() => heading.value?.focus());
  }

  const notices = computed(() => {
    const person = view.person;
    const requests = data.value.requests
      .filter((request) => request.to === person || request.from === person)
      .map((request) => {
        const incoming = request.to === person;
        return {
          id:
            person +
            '/request/' +
            (request.id ??
              [request.from, request.fromDate, request.to, request.date].join(
                '/',
              )),
          title: incoming
            ? 'Входящая заявка на подмену'
            : 'Подмена ждёт подтверждения',
          detail:
            people.value[incoming ? request.from : request.to]?.name +
            ' · ' +
            fullDate.format(parse(request.date)),
          open: () =>
            openShift(person, incoming ? request.date : request.fromDate),
        };
      });
    return [
      ...requests,
      ...upcomingReports.value.map((report) => ({
        id: [person, 'report', report.id, report.date].join('/'),
        title: 'Отчёт: ' + report.title,
        detail: 'Сдать ' + fullDate.format(parse(report.date)),
        open: () => openEditor('report', report),
      })),
    ];
  });
  const unread = computed(
    () => notices.value.filter((item) => !read.value.has(item.id)).length,
  );

  function markRead(ids: string[]) {
    ids.forEach((id) => read.value.add(id));
    try {
      localStorage.setItem(
        readKey,
        JSON.stringify([...read.value].slice(-300)),
      );
    } catch {
      // Keep read state for the remainder of this session.
    }
    bell.value?.focus();
  }

  function openNotice(notice: (typeof notices.value)[number]) {
    markRead([notice.id]);
    noticeOpen.value = false;
    notice.open();
  }

  return {
    ready,
    people,
    actions,
    bell,
    accountButton,
    accountPanel,
    accountOpen,
    noticeOpen,
    status,
    editor,
    help,
    heading,
    personalDays,
    editorError,
    edit,
    fields,
    read,
    data,
    shifts,
    today,
    weekday,
    dateNumber,
    fullDate,
    iso,
    parse,
    relative,
    displayed,
    requestAt,
    view,
    filters,
    agendaOffset,
    readableDay,
    weekDates,
    weekLabel,
    jumpDate,
    workingDays,
    hours,
    daysOff,
    team,
    currentName,
    initials,
    next,
    upcomingReports,
    shiftLabel,
    pendingLabel,
    vacations,
    reports,
    editorTitle,
    editorCaption,
    editorPending,
    showRemove,
    notices,
    unread,
    openEditor,
    submitEditor,
    removeEditor,
    openShift,
    changeJumpDate,
    openNext,
    openUpcoming,
    openHelpSection,
    markRead,
    openNotice,
    logout,
  };
}
