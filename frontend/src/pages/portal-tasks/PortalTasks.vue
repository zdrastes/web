<script setup lang="ts">
import { views } from './tasks';
import { useTaskPage } from './use-task-page';

const {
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
} = useTaskPage();
const fields = { status: 'Статус', tag: 'Метка' } as const;
</script>

<template>
  <header class="shell">
    <div class="supporthub-heading">
      <a href="./" aria-label="SupportHub — главная"
        ><span class="supporthub-logo" role="img" aria-label="SupportHub"></span
      ></a>
      <span class="supporthub-caption"
        ><strong>Задачи</strong
        ><span class="supporthub-subtitle">Проект и команда</span></span
      >
    </div>
    <div id="portal-profile-controls" ref="profile" :hidden="!username">
      <button
        id="portal-help-button"
        type="button"
        aria-label="Помощь"
        aria-haspopup="dialog"
        title="Помощь"
        @click="
          profileOpen = false;
          help?.showModal();
        "
      >
        ?
      </button>
      <button
        id="portal-profile-button"
        ref="profileButton"
        type="button"
        :aria-label="initials + ' — Аккаунт: ' + accountName"
        aria-controls="portal-profile-panel"
        :aria-expanded="profileOpen"
        @click="profileOpen = !profileOpen"
      >
        {{ initials }}
      </button>
      <section
        id="portal-profile-panel"
        aria-labelledby="portal-profile-title"
        :hidden="!profileOpen"
      >
        <h2 id="portal-profile-title">Аккаунт</h2>
        <dl>
          <div>
            <dt>Пользователь</dt>
            <dd id="portal-profile-name">{{ accountName }}</dd>
          </div>
          <div>
            <dt id="portal-profile-kind">Профиль</dt>
            <dd id="portal-profile-team">SSO</dd>
          </div>
        </dl>
        <button id="portal-profile-logout" type="button" @click="logout">
          Выйти
        </button>
      </section>
    </div>
  </header>
  <main id="tasks-workspace" class="shell">
    <a class="back" href="./">← На главную</a>
    <h1 id="tasks-heading">{{ views[view][0] }}</h1>
    <p id="tasks-subtitle" class="subtitle muted">{{ subtitle }}</p>
    <nav class="task-views" aria-label="Разделы задач">
      <button
        v-for="([title], key) in views"
        :key="key"
        type="button"
        :data-task-view="key"
        :aria-pressed="view === key"
        @click="switchView(key)"
      >
        {{ title }}
      </button>
    </nav>
    <label id="task-employee-field" :hidden="!username"
      ><span id="task-employee-label">Исполнитель</span>
      <select id="task-employee">
        <option v-if="username" :value="username">{{ accountName }}</option>
      </select></label
    >
    <div class="bento" :class="{ 'daily-view': today }">
      <section class="card metrics" aria-labelledby="metrics-title">
        <h2 id="metrics-title">Сводка по задачам</h2>
        <svg class="card-icon" viewBox="0 0 36 36" aria-hidden="true">
          <rect width="36" height="36" rx="11" fill="#EFEAFC" />
          <path
            d="M11 24v-5m7 5V12m7 12v-8"
            stroke="#7961B2"
            stroke-width="2.2"
            stroke-linecap="round"
          />
        </svg>
        <dl>
          <div>
            <dt>Всего</dt>
            <dd id="task-total">{{ ready ? visible.length : '—' }}</dd>
          </div>
          <div>
            <dt id="task-open-label">
              {{ today ? 'Ждут действия' : 'Открытые' }}
            </dt>
            <dd id="task-open">{{ ready ? openCount : '—' }}</dd>
          </div>
          <div>
            <dt id="task-active-label">
              {{
                today
                  ? 'Закрыты или перенесены'
                  : ready
                    ? 'Закрытые'
                    : 'В работе и ожидании'
              }}
            </dt>
            <dd id="task-active">
              {{ ready ? visible.length - openCount : '—' }}
            </dd>
          </div>
        </dl>
      </section>
      <section class="card tasks" aria-labelledby="tasks-title">
        <h2 id="tasks-title">Список задач</h2>
        <p id="task-list-source" class="muted">Задачи из кэша WB Tracker.</p>
        <div
          class="table-scroll"
          tabindex="0"
          role="region"
          aria-labelledby="tasks-title"
        >
          <table class="reason-table" aria-labelledby="tasks-title">
            <thead>
              <tr>
                <th scope="col">Задача</th>
                <th
                  v-for="(label, field) in fields"
                  :key="field"
                  scope="col"
                  :aria-sort="
                    sortKey === field
                      ? direction === 1
                        ? 'ascending'
                        : 'descending'
                      : undefined
                  "
                >
                  <div class="column-actions">
                    <button
                      class="sort-column"
                      :class="{ 'filter-active': filters[field] }"
                      type="button"
                      :data-column-filter="field"
                      aria-haspopup="dialog"
                      :aria-label="filterName(field)"
                      @click="openPicker(field)"
                    >
                      {{ label }}
                    </button>
                    <button
                      class="sort-column sort-arrow"
                      type="button"
                      :data-sort="field"
                      :aria-label="sortName(field)"
                      :title="sortName(field)"
                      @click="sort(field)"
                    >
                      <span aria-hidden="true">{{ arrow(field) }}</span>
                    </button>
                  </div>
                </th>
                <th
                  scope="col"
                  title="Дата создания"
                  :aria-sort="
                    sortKey === 'date'
                      ? direction === 1
                        ? 'ascending'
                        : 'descending'
                      : undefined
                  "
                >
                  <button
                    class="sort-column"
                    type="button"
                    data-sort="date"
                    :aria-label="sortName('date')"
                    :title="sortName('date')"
                    @click="sort('date')"
                  >
                    Дата <span aria-hidden="true">{{ arrow('date') }}</span>
                  </button>
                </th>
                <th scope="col" class="filter-cell">
                  <div class="action-heading">
                    <span class="action-title">Действие</span
                    ><button
                      id="reset-filters"
                      type="button"
                      class="reset-filter"
                      aria-label="Сбросить фильтры"
                      title="Сбросить фильтры"
                      :disabled="
                        !filters.status &&
                        !filters.tag &&
                        sortKey === 'status' &&
                        direction === 1
                      "
                      @click="resetAndFocus"
                    >
                      <svg
                        width="15"
                        height="15"
                        viewBox="0 0 16 16"
                        fill="none"
                        aria-hidden="true"
                      >
                        <path
                          d="M3 7a5 5 0 1 1 .8 4.7M3 7V3m0 4h4"
                          stroke="currentColor"
                          stroke-width="1.4"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                        />
                      </svg>
                    </button>
                  </div>
                </th>
              </tr>
            </thead>
            <tbody id="reason-list">
              <tr v-for="task in rows" :key="task.cache_key">
                <th scope="row" class="reason-name">
                  {{ task.title
                  }}<span class="reason-detail">{{
                    [task.id, task.executor_name || task.executor]
                      .filter(Boolean)
                      .join(' · ')
                  }}</span>
                </th>
                <td>
                  <span
                    class="status-label"
                    :data-status="style(status(task))"
                    >{{ shownStatus(task) }}</span
                  >
                </td>
                <td>
                  <span class="task-tag">{{
                    task.labels.join(', ') || '—'
                  }}</span>
                </td>
                <td class="task-date">
                  <time :datetime="task.date">{{
                    task.date ? task.date.split('-').reverse().join('.') : '—'
                  }}</time>
                </td>
                <td class="filter-cell">
                  <div v-if="today" class="daily-actions">
                    <template v-if="status(task) === 'waiting'">
                      <button
                        type="button"
                        @click="save(task, { status: 'closed' })"
                      >
                        Закрыть
                      </button>
                      <button type="button" @click="openMove(task)">
                        Перенести
                      </button>
                    </template>
                    <button
                      v-else
                      type="button"
                      @click="save(task, { status: 'waiting' })"
                    >
                      Изменить
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p id="daily-feedback" class="muted" role="status">{{ feedback }}</p>
        <p id="reason-empty" class="muted" role="status">{{ empty }}</p>
        <nav
          id="tasks-pagination"
          class="tasks-pagination"
          aria-label="Страницы списка задач"
          :hidden="pageCount < 2"
        >
          <button
            type="button"
            class="page-arrow"
            aria-label="Предыдущая страница"
            :disabled="currentPage <= 1"
            @click="goToPage(currentPage - 1)"
          >
            ‹
          </button>
          <button
            v-for="number in numbers"
            :key="number"
            type="button"
            :aria-label="'Страница ' + number + ' из ' + pageCount"
            :aria-current="number === currentPage ? 'page' : undefined"
            @click="goToPage(number)"
          >
            {{ number }}
          </button>
          <button
            type="button"
            class="page-arrow"
            aria-label="Следующая страница"
            :disabled="currentPage >= pageCount"
            @click="goToPage(currentPage + 1)"
          >
            ›
          </button>
        </nav>
      </section>
      <section class="card distribution" aria-labelledby="status-chart-title">
        <h2 id="status-chart-title">Задачи по статусам</h2>
        <div id="reason-chart" class="status-chart" aria-live="polite">
          <template v-if="ready">
            <div
              v-for="item in chart"
              :key="item.value"
              class="status-row"
              :data-status="style(item.value)"
            >
              <span>{{ item.label }}</span>
              <div class="status-track" aria-hidden="true">
                <div class="status-fill" :style="{ width: item.width }"></div>
              </div>
              <strong>{{ item.count }}</strong>
            </div>
          </template>
        </div>
      </section>
    </div>
  </main>
  <dialog
    id="move-task-dialog"
    ref="moveDialog"
    aria-labelledby="move-task-title"
  >
    <form id="move-task-form" @submit.prevent="submitMove">
      <h2 id="move-task-title">Перенести задачу</h2>
      <p id="move-task-name" class="muted">
        {{ moving ? moving.id + ' · ' + moving.title : '' }}
      </p>
      <label for="move-task-date">Новая дата</label>
      <input
        id="move-task-date"
        ref="moveDate"
        v-model="moveValue"
        type="date"
        required
      />
      <div class="move-actions">
        <button
          id="move-task-cancel"
          type="button"
          @click="moveDialog?.close()"
        >
          Отмена</button
        ><button type="submit">Перенести</button>
      </div>
      <p id="move-task-error" class="muted" role="status">{{ moveError }}</p>
    </form>
  </dialog>
  <dialog
    id="task-picker"
    ref="picker"
    aria-labelledby="picker-title"
    @close="focusFilter"
  >
    <div class="picker-head">
      <h2 id="picker-title">
        {{ editing === 'tag' ? 'Фильтр по метке' : 'Фильтр по статусу' }}
      </h2>
      <button id="picker-close" type="button" @click="picker?.close()">
        Закрыть
      </button>
    </div>
    <label id="picker-search-label" :hidden="editing !== 'tag'"
      >Поиск метки
      <input
        id="picker-search"
        ref="search"
        v-model="query"
        type="search"
        autocomplete="off"
    /></label>
    <div id="picker-options">
      <button
        type="button"
        :aria-pressed="filters[editing] === ''"
        @click="applyFilter('')"
      >
        {{ editing === 'tag' ? 'Все метки' : 'Все статусы' }}
      </button>
      <button
        v-for="[value, label] in options"
        :key="value"
        type="button"
        :aria-pressed="filters[editing] === value"
        @click="applyFilter(value)"
      >
        {{ label }}
      </button>
    </div>
    <p id="picker-message" class="muted" role="status">
      {{
        options.length
          ? ''
          : editing === 'tag'
            ? 'Метки не найдены.'
            : 'Статусы не найдены.'
      }}
    </p>
  </dialog>
  <dialog id="portal-help" ref="help" aria-labelledby="portal-help-title">
    <div class="portal-help-head">
      <h2 id="portal-help-title">Помощь</h2>
      <button id="portal-help-close" type="button" @click="help?.close()">
        Закрыть
      </button>
    </div>
    <details>
      <summary>Как найти задачи</summary>
      <p>
        Переключайтесь между задачами проекта, задачами на сегодня и командными
        задачами. В персональных разделах выберите сотрудника.
      </p>
    </details>
    <details>
      <summary>Как отфильтровать и отсортировать</summary>
      <p>
        Нажмите название столбца «Статус» или «Метка» для фильтра. Стрелки
        меняют сортировку, а кнопка после даты сбрасывает настройки списка.
      </p>
    </details>
    <details>
      <summary>Как закрыть или перенести задачу</summary>
      <p>
        На вкладке «Мои задачи на сегодня» используйте кнопки в столбце
        «Действие». Кнопка «Изменить» возвращает задачу в ожидание действия.
      </p>
    </details>
  </dialog>
</template>
