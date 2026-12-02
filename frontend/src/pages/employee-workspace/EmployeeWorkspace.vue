<script setup lang="ts">
import { useEmployeeWorkspace } from './useEmployeeWorkspace';

const {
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
} = useEmployeeWorkspace();
</script>

<template>
  <template v-if="ready">
    <header class="shell">
      <div class="supporthub-heading">
        <a class="logo" href="./" aria-label="SupportHub — главная"
          ><span
            class="supporthub-logo"
            role="img"
            aria-label="SupportHub"
          ></span></a
        ><span class="supporthub-caption"
          ><strong>Пространство сотрудника</strong
          ><span class="supporthub-subtitle"
            >Смены, отпуска и отчёты</span
          ></span
        >
      </div>
      <div id="workspace-actions" ref="actions" class="notices">
        <button
          id="help-button"
          type="button"
          commandfor="workspace-help"
          command="show-modal"
          aria-label="Помощь"
          aria-haspopup="dialog"
          title="Помощь"
        >
          ?
        </button>
        <button
          id="bell"
          ref="bell"
          type="button"
          aria-controls="notice-panel"
          :aria-label="
            unread ? 'Уведомления, непрочитанных: ' + unread : 'Уведомления'
          "
          :aria-expanded="noticeOpen"
          @click="
            accountOpen = false;
            noticeOpen = !noticeOpen;
          "
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            aria-hidden="true"
            fill="none"
            stroke="currentColor"
            stroke-width="1.7"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M18 8a6 6 0 0 0-12 0c0 6-3 7-3 9h18c0-2-3-3-3-9M10 21h4" />
          </svg>
          <span id="bell-count" aria-hidden="true" :hidden="!unread">{{
            unread > 99 ? '99+' : unread
          }}</span>
        </button>
        <button
          id="account-button"
          ref="accountButton"
          type="button"
          aria-labelledby="account-initials account-title account-name"
          aria-controls="account-panel"
          :aria-label="'Аккаунт: ' + currentName"
          :aria-expanded="accountOpen"
          @click="
            noticeOpen = false;
            accountOpen = !accountOpen;
          "
        >
          <span id="account-initials">{{ initials }}</span>
        </button>
        <section
          id="account-panel"
          ref="accountPanel"
          aria-labelledby="account-title"
          :hidden="!accountOpen"
        >
          <h2 id="account-title">Аккаунт</h2>
          <dl>
            <div>
              <dt>Сотрудник</dt>
              <dd id="account-name">{{ currentName }}</dd>
            </div>
            <div>
              <dt>Роль</dt>
              <dd>Сотрудник L2</dd>
            </div>
            <div>
              <dt>Профиль</dt>
              <dd>SSO</dd>
            </div>
          </dl>
          <button id="account-logout" type="button" @click="logout">
            Выйти
          </button>
        </section>
        <section
          id="notice-panel"
          aria-labelledby="notice-heading"
          :hidden="!noticeOpen"
        >
          <div class="notice-head">
            <h2 id="notice-heading">Уведомления</h2>
            <button
              id="read-notices"
              :disabled="!unread"
              @click="markRead(notices.map((item) => item.id))"
            >
              Прочитать все
            </button>
          </div>
          <p id="notice-person">{{ currentName }}</p>
          <ul id="notice-list">
            <li v-for="notice in notices" :key="notice.id">
              <button
                type="button"
                class="notice"
                :class="{ unread: !read.has(notice.id) }"
                @click="openNotice(notice)"
              >
                <strong>{{ notice.title }}</strong><small>{{
                  notice.detail
                }}</small>
              </button>
            </li>
          </ul>
        </section>
      </div>
    </header>

    <main id="workspace-main" class="shell schedule">
      <a class="back" href="./">← На главную</a>
      <section class="welcome" aria-labelledby="welcome-title">
        <div>
          <p>Пространство сотрудника</p>
          <h1 id="welcome-title">Сегодня {{ readableDay.format(today) }}</h1>
        </div>
        <a class="dashboard-link" href="#work-schedules">Открыть графики ↓</a>
      </section>
      <div class="dashboard">
        <section class="dash-card agenda" aria-labelledby="agenda-title">
          <div class="card-head">
            <div>
              <h2 id="agenda-title">Мои события</h2>
              <p>Календарь Outlook</p>
            </div>
            <svg
              class="card-icon"
              viewBox="0 0 40 40"
              aria-hidden="true"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <rect width="40" height="40" rx="12" fill="#EEE8FC" />
              <rect
                x="11"
                y="12"
                width="18"
                height="17"
                rx="4"
                stroke="#7459B1"
                stroke-width="1.7"
              />
              <path
                d="M11 18h18m-13-7v4m8-4v4m-8 8h3m3 0h3"
                stroke="#7459B1"
                stroke-width="1.7"
                stroke-linecap="round"
              />
            </svg>
          </div>
          <div class="agenda-nav" aria-label="Дата событий">
            <button
              id="agenda-prev"
              type="button"
              aria-label="Предыдущий день"
              @click="agendaOffset--"
            >
              ←
            </button>
            <strong id="agenda-date" aria-live="polite">{{
              dateNumber.format(parse(relative(agendaOffset)))
            }}</strong>
            <button
              id="agenda-next"
              type="button"
              aria-label="Следующий день"
              @click="agendaOffset++"
            >
              →
            </button>
            <button
              id="agenda-today"
              type="button"
              :disabled="agendaOffset === 0"
              @click="agendaOffset = 0"
            >
              Сегодня
            </button>
          </div>
          <div id="agenda-events">
            <p class="agenda-empty">На этот день событий нет.</p>
          </div>
          <a
            class="dashboard-link"
            href="https://outlook.office.com/calendar/"
            target="_blank"
            rel="noopener noreferrer"
            >Открыть Outlook ↗</a
          >
        </section>
        <section class="dash-card next" aria-labelledby="next-title">
          <div class="card-head">
            <h2 id="next-title">Ближайшая смена</h2>
            <svg
              class="card-icon"
              viewBox="0 0 110 100"
              aria-hidden="true"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <circle
                cx="64"
                cy="54"
                r="38"
                fill="#CFCEF5"
                fill-opacity=".33"
              />
              <circle
                cx="64"
                cy="54"
                r="28"
                fill="#E3DFFA"
                fill-opacity=".75"
              />
              <path
                d="M64 36v18l11 7"
                stroke="#7060AE"
                stroke-width="3"
                stroke-linecap="round"
              />
              <path
                d="M26 24v10m-5-5h10m66 46v12m-6-6h12"
                stroke="#F0DEFA"
                stroke-width="2"
                stroke-linecap="round"
              />
            </svg>
          </div>
          <p id="next-person">{{ currentName }}</p>
          <strong id="next-date">{{
            next ? fullDate.format(parse(next.date)) : 'Смены не найдены'
          }}</strong>
          <p id="next-time">{{ next ? next.shift.time + ' · МСК' : '' }}</p>
          <button
            id="open-next"
            type="button"
            :disabled="!next"
            @click="openNext"
          >
            Открыть смену ↗
          </button>
        </section>
        <section
          class="dash-card upcoming-report"
          aria-labelledby="upcoming-report-heading"
        >
          <h2 id="upcoming-report-heading">Ближайший отчёт</h2>
          <div class="report-preview" aria-live="polite">
            <p id="upcoming-report-person">{{ currentName }}</p>
            <strong id="upcoming-report-title">{{
              upcomingReports[0]?.title ?? 'Нет предстоящих отчётов'
            }}</strong>
            <p id="upcoming-report-date">
              {{
                upcomingReports[0]
                  ? fullDate.format(parse(upcomingReports[0].date))
                  : ''
              }}
            </p>
          </div>
          <button
            id="open-upcoming-report"
            type="button"
            :hidden="!upcomingReports.length"
            @click="openUpcoming"
          >
            К моим отчётам ↗
          </button>
        </section>
        <section class="dash-card news" aria-labelledby="news-title">
          <div class="card-head">
            <div>
              <h2 id="news-title">Новости команды</h2>
              <p>Объявлений пока нет</p>
            </div>
            <svg
              class="card-icon"
              viewBox="0 0 40 40"
              aria-hidden="true"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <rect width="40" height="40" rx="12" fill="#FBEAF0" />
              <rect
                x="11"
                y="12"
                width="18"
                height="17"
                rx="4"
                stroke="#AA5F7D"
                stroke-width="1.7"
              />
              <path
                d="M15 17h10m-10 4h10m-10 4h6"
                stroke="#AA5F7D"
                stroke-width="1.7"
                stroke-linecap="round"
              />
            </svg>
          </div>
        </section>
      </div>
      <h2 id="work-schedules" ref="heading" tabindex="-1">Рабочие графики</h2>
      <div class="tabs" role="group" aria-label="Вид графика">
        <button
          id="personal-tab"
          type="button"
          aria-controls="personal-view"
          :aria-pressed="view.page === 'personal'"
          @click="view.page = 'personal'"
        >
          Мой график
        </button>
        <button
          id="team-tab"
          type="button"
          aria-controls="team-view"
          :aria-pressed="view.page === 'team'"
          @click="view.page = 'team'"
        >
          График команды
        </button>
        <button
          id="vacation-tab"
          type="button"
          aria-controls="vacation-view"
          :aria-pressed="view.page === 'vacation'"
          @click="view.page = 'vacation'"
        >
          Отпуска
        </button>
        <button
          id="report-tab"
          type="button"
          aria-controls="report-view"
          :aria-pressed="view.page === 'report'"
          @click="view.page = 'report'"
        >
          Отчёты
        </button>
      </div>
      <section class="calendar" aria-label="Графики сотрудника и команды">
        <div
          id="week-nav"
          class="week-nav"
          :hidden="view.page !== 'personal' && view.page !== 'team'"
        >
          <h2 id="week-label" aria-live="polite">{{ weekLabel }}</h2>
          <button
            id="previous-week"
            type="button"
            aria-label="Предыдущая неделя"
            @click="view.week--"
          >
            ←
          </button>
          <label class="date-jump"
            >К дате
            <input
              id="jump-date"
              type="date"
              :value="jumpDate"
              @change="changeJumpDate"
          /></label>
          <button
            id="this-week"
            type="button"
            :disabled="view.week === 0"
            @click="view.week = 0"
          >
            Текущая неделя
          </button>
          <button
            id="next-week"
            type="button"
            aria-label="Следующая неделя"
            @click="view.week++"
          >
            →
          </button>
        </div>
        <section
          id="personal-view"
          aria-labelledby="personal-title"
          :hidden="view.page !== 'personal'"
        >
          <div class="view-head">
            <h3 id="personal-title">Личный график</h3>
            <label class="person-select"
              >Сотрудник
              <select id="person-select" v-model.number="view.person">
                <option
                  v-for="(person, index) in people"
                  :key="index"
                  :value="index"
                >
                  {{ person.name }}
                </option>
              </select></label
            >
          </div>
          <div class="summary" aria-label="Итоги недели">
            <div>
              <strong id="shift-total">{{ workingDays }}</strong><span
                >Смены</span
              >
            </div>
            <div>
              <strong id="hours-total">{{ hours }} ч</strong
              ><span>Рабочие часы</span>
            </div>
            <div>
              <strong id="off-total">{{ daysOff }}</strong><span>Выходные</span>
            </div>
          </div>
          <ol id="personal-days" ref="personalDays" class="days">
            <li
              v-for="date in weekDates"
              :key="iso(date)"
              class="day-card"
              :class="{
                current: +date === +today,
                'pending-day': requestAt(view.person, iso(date)),
              }"
            >
              <strong class="day-name">{{ weekday.format(date) }}</strong><span
                class="day-date"
                >{{ dateNumber.format(date) }}</span
              >
              <span v-if="+date === +today" class="today-tag">Сегодня</span>
              <button
                type="button"
                class="shift-edit"
                :class="{ 'pending-shift': requestAt(view.person, iso(date)) }"
                :aria-label="shiftLabel(view.person, iso(date))"
                @click="openShift(view.person, iso(date))"
              >
                <div class="shift" :class="displayed(view.person, iso(date))">
                  <strong>{{
                    shifts[displayed(view.person, iso(date))].label
                  }}</strong>
                  <span v-if="shifts[displayed(view.person, iso(date))].time">{{
                    shifts[displayed(view.person, iso(date))].time
                  }}</span>
                </div>
                <span
                  v-if="requestAt(view.person, iso(date))"
                  class="pending-label"
                  >{{ pendingLabel(view.person, iso(date)) }}</span
                >
              </button>
            </li>
          </ol>
        </section>
        <section
          id="team-view"
          aria-labelledby="team-title"
          :hidden="view.page !== 'team'"
        >
          <div class="view-head"><h3 id="team-title">Смены команды</h3></div>
          <div class="filters">
            <label
              >Сотрудник
              <select id="team-filter" v-model="filters.team">
                <option value="">Вся команда</option>
                <option
                  v-for="(person, index) in people"
                  :key="index"
                  :value="String(index)"
                >
                  {{ person.name }}
                </option>
              </select></label
            >
          </div>
          <div
            class="table-wrap"
            tabindex="0"
            role="region"
            aria-label="Таблица графика команды"
          >
            <table aria-labelledby="team-title">
              <thead id="team-head">
                <tr>
                  <th scope="col">Сотрудник</th>
                  <th
                    v-for="date in weekDates"
                    :key="iso(date)"
                    scope="col"
                    :class="{ current: +date === +today }"
                  >
                    <strong class="day-name">{{
                      weekday.format(date)
                    }}</strong><span class="day-date">{{
                      dateNumber.format(date)
                    }}</span>
                  </th>
                </tr>
              </thead>
              <tbody id="team-body">
                <tr v-for="{ person, index } in team" :key="index">
                  <th class="person" scope="row">{{ person.name }}</th>
                  <td
                    v-for="date in weekDates"
                    :key="iso(date)"
                    :class="{
                      current: +date === +today,
                      'pending-day': requestAt(index, iso(date)),
                    }"
                  >
                    <button
                      type="button"
                      class="shift-edit"
                      :class="{ 'pending-shift': requestAt(index, iso(date)) }"
                      :aria-label="shiftLabel(index, iso(date))"
                      @click="openShift(index, iso(date))"
                    >
                      <div class="shift" :class="displayed(index, iso(date))">
                        <strong>{{
                          shifts[displayed(index, iso(date))].label
                        }}</strong>
                        <span v-if="shifts[displayed(index, iso(date))].time">{{
                          shifts[displayed(index, iso(date))].time
                        }}</span>
                      </div>
                      <span
                        v-if="requestAt(index, iso(date))"
                        class="pending-label"
                        >{{ pendingLabel(index, iso(date)) }}</span
                      >
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
        <section
          id="vacation-view"
          aria-labelledby="vacation-title"
          :hidden="view.page !== 'vacation'"
        >
          <div class="view-head">
            <h3 id="vacation-title">График отпусков команды</h3>
            <button
              id="add-vacation"
              type="button"
              class="primary"
              @click="openEditor('vacation', {})"
            >
              Добавить отпуск
            </button>
          </div>
          <div class="filters">
            <label
              >Сотрудник
              <select id="vacation-filter" v-model="filters.vacation">
                <option value="">Вся команда</option>
                <option
                  v-for="(person, index) in people"
                  :key="index"
                  :value="String(index)"
                >
                  {{ person.name }}
                </option>
              </select></label
            ><label
              >Период
              <select id="vacation-period" v-model="filters.vacationPeriod">
                <option value="">Все даты</option>
                <option value="upcoming">Сегодня и позже</option>
                <option value="past">Прошедшие</option>
              </select></label
            >
          </div>
          <div id="vacation-list" class="entry-list">
            <div
              v-for="{ item, title, dates } in vacations"
              :key="item.id"
              class="entry"
            >
              <div>
                <strong>{{ title }}</strong><span>{{ dates }}</span>
              </div>
              <button
                type="button"
                :aria-label="'Изменить: ' + title"
                @click="openEditor('vacation', item)"
              >
                Изменить
              </button>
            </div>
            <p v-if="!vacations.length" class="legend">
              {{
                data.vacations.length
                  ? 'По выбранным фильтрам ничего не найдено.'
                  : 'Отпусков пока нет.'
              }}
            </p>
          </div>
        </section>
        <section
          id="report-view"
          aria-labelledby="report-title"
          :hidden="view.page !== 'report'"
        >
          <div class="view-head">
            <h3 id="report-title">График отчётов</h3>
            <button
              id="add-report"
              type="button"
              class="primary"
              @click="openEditor('report', {})"
            >
              Добавить отчёт
            </button>
          </div>
          <div class="filters">
            <label
              >Ответственный
              <select id="report-filter" v-model="filters.report">
                <option value="">Вся команда</option>
                <option
                  v-for="(person, index) in people"
                  :key="index"
                  :value="String(index)"
                >
                  {{ person.name }}
                </option>
              </select></label
            ><label
              >Период
              <select id="report-period" v-model="filters.reportPeriod">
                <option value="">Все даты</option>
                <option value="upcoming">Сегодня и позже</option>
                <option value="past">Прошедшие</option>
              </select></label
            ><label
              >Название
              <input
                id="report-search"
                v-model="filters.search"
                type="search"
                placeholder="Поиск отчёта"
            /></label>
          </div>
          <div id="report-list" class="entry-list">
            <div
              v-for="{ item, title, dates } in reports"
              :key="item.id"
              class="entry"
            >
              <div>
                <strong>{{ title }}</strong><span>{{ dates }}</span>
              </div>
              <button
                type="button"
                :aria-label="'Изменить: ' + title"
                @click="openEditor('report', item)"
              >
                Изменить
              </button>
            </div>
            <p v-if="!reports.length" class="legend">
              {{
                data.reports.length
                  ? 'По выбранным фильтрам ничего не найдено.'
                  : 'Отчётов пока нет.'
              }}
            </p>
          </div>
        </section>
        <p class="legend">
          Время московское. Рабочие часы указаны за вычетом часового перерыва.
          Все данные вымышлены. Изменения сохраняются только в этом браузере.
        </p>
      </section>
      <p id="status" role="status">{{ status }}</p>
    </main>
    <dialog id="editor" ref="editor" aria-labelledby="editor-title">
      <form id="editor-form" @submit.prevent="submitEditor">
        <h2 id="editor-title">{{ editorTitle }}</h2>
        <p id="editor-caption">{{ editorCaption }}</p>
        <div id="editor-fields" class="editor-fields">
          <p v-if="editorPending" class="pending-label">{{ editorPending }}</p>
          <label v-for="field in fields" :key="field.name">
            {{ field.label }}
            <select
              v-if="field.options"
              v-model="field.value"
              :name="field.name"
              required
            >
              <option
                v-for="[value, text] in field.options"
                :key="value"
                :value="value"
              >
                {{ text }}
              </option>
            </select>
            <input
              v-else
              v-model="field.value"
              :name="field.name"
              :type="field.type"
              :maxlength="field.type === 'text' ? 120 : undefined"
              required
            />
          </label>
        </div>
        <p id="editor-error" role="alert">{{ editorError }}</p>
        <div class="editor-actions">
          <button
            id="editor-remove"
            type="button"
            class="danger"
            :hidden="!showRemove"
            @click="removeEditor"
          >
            {{ edit?.kind === 'request' ? 'Отменить заявку' : 'Удалить' }}
          </button>
          <button id="editor-cancel" type="button" @click="editor?.close()">
            Отмена
          </button>
          <button
            type="submit"
            class="primary"
            :hidden="edit?.kind === 'request'"
          >
            Сохранить
          </button>
        </div>
      </form>
    </dialog>
    <dialog id="workspace-help" ref="help" aria-labelledby="help-title">
      <div class="help-head">
        <h2 id="help-title">Помощь</h2>
        <form method="dialog">
          <button type="submit" autofocus>Закрыть</button>
        </form>
      </div>
      <div class="help-topics">
        <details>
          <summary>Как добавить отпуск</summary>
          <p>
            Откройте «Отпуска» и нажмите «Добавить отпуск». Выберите сотрудника,
            первый и последний день, затем сохраните. Чтобы изменить даты,
            нажмите «Изменить» рядом с отпуском.
          </p>
          <button
            type="button"
            data-help-section="vacation"
            @click="openHelpSection('vacation')"
          >
            Открыть отпуска ↗
          </button>
        </details>
        <details>
          <summary>Как попросить коллегу подменить</summary>
          <p>
            В «Моём графике» нажмите на свою смену. Выберите коллегу в поле «Кто
            работает или подменит» и сохраните. В графике появится отметка об
            ожидании. До подтверждения исходная смена остаётся в графике. Заявку
            можно отменить.
          </p>
          <button
            type="button"
            data-help-section="personal"
            @click="openHelpSection('personal')"
          >
            Открыть мой график ↗
          </button>
        </details>
        <details>
          <summary>Как посмотреть график команды</summary>
          <p>
            В «Графике команды» выберите неделю стрелками или через поле «К
            дате». Фильтр «Сотрудник» покажет расписание одного коллеги.
          </p>
          <button
            type="button"
            data-help-section="team"
            @click="openHelpSection('team')"
          >
            Открыть график команды ↗
          </button>
        </details>
        <details>
          <summary>Как назначить отчёт</summary>
          <p>
            В разделе «Отчёты» нажмите «Добавить отчёт», укажите название,
            ответственного и дату сдачи. Ближайший назначенный отчёт появится на
            главном экране сотрудника.
          </p>
          <button
            type="button"
            data-help-section="report"
            @click="openHelpSection('report')"
          >
            Открыть отчёты ↗
          </button>
        </details>
        <details>
          <summary>Где посмотреть уведомления</summary>
          <p>
            Нажмите на колокольчик справа. Там есть напоминания о встречах,
            сроки отчётов и заявки на подмену. Нажмите на уведомление, чтобы
            открыть соответствующую запись.
          </p>
        </details>
      </div>
      <p class="legend">Изменения сохраняются в текущем браузере.</p>
    </dialog>
  </template>
</template>
