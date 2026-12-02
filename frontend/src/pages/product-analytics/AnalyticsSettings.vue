<script setup lang="ts">
import { nextTick, useTemplateRef } from 'vue';
import { type AnalyticsApi, type AnalyticsUser } from './useAnalyticsSession';
import {
  SETTINGS_TABS,
  USER_FUNCTIONS,
  USER_ROLES,
  useAnalyticsSettings,
} from './useAnalyticsSettings';

const props = defineProps<{
  open: boolean;
  user: AnalyticsUser | null;
  api: AnalyticsApi;
}>();
const emit = defineEmits<{ close: []; saved: [] }>();
const {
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
} = useAnalyticsSettings(
  () => props.open,
  () => props.user,
  props.api,
  () => emit('saved'),
);

const productName = useTemplateRef('productName');

async function addProduct() {
  if (loading.value) return;
  productEditing.value = { name: '', namespace: '', project_code: '' };
  await nextTick();
  productName.value?.focus();
}
</script>

<template>
  <div id="ld-settings-panel" class="auth-overlay" :hidden="!open">
    <div class="panel settings-panel">
      <div class="settings-head">
        <h2>Настройки</h2>
        <button
          id="ld-settings-close"
          class="upload"
          type="button"
          @click="emit('close')"
        >
          <span>Закрыть</span>
        </button>
      </div>
      <div class="settings-body">
        <nav class="settings-nav" aria-label="Разделы настроек">
          <button
            v-for="tab in SETTINGS_TABS"
            :id="'ld-tab-' + tab.key"
            :key="tab.key"
            type="button"
            :hidden="!has(tab.permission)"
            :aria-pressed="activeTab === tab.key"
            @click="activeTab = tab.key"
          >
            {{ tab.label }}
          </button>
        </nav>
        <div class="settings-content">
          <section
            id="ld-pane-products"
            class="settings-pane"
            aria-label="Настройки проектов"
            :hidden="activeTab !== 'products'"
          >
            <p class="settings-msg">
              Проекты синхронизируются с трекером: укажите namespace и код
              проекта — по ним подтягиваются задачи и метки.
            </p>
            <div class="settings-products-row">
              <nav
                id="ld-products-nav"
                class="products settings-products"
                aria-label="Проекты"
              >
                <span
                  v-for="product in products"
                  :key="product.id"
                  class="product-tab"
                >
                  <button
                    type="button"
                    :aria-pressed="product.id === selectedProduct"
                    :disabled="busy"
                    @click="selectProduct(product, 'products')"
                  >
                    {{ product.name }}
                  </button>
                </span>
                <button
                  class="product-add"
                  type="button"
                  title="Добавить проект"
                  aria-label="Добавить проект"
                  :disabled="busy"
                  @click="addProduct"
                >
                  +
                </button>
              </nav>
            </div>
            <div
              id="ld-product-form"
              class="panel settings-product-form"
              :hidden="!productEditing"
            >
              <template v-if="productEditing">
                <div class="settings-product-form-row">
                  <input
                    id="ld-product-name"
                    ref="productName"
                    v-model="productEditing.name"
                    class="settings-name"
                    placeholder="Название проекта"
                  />
                  <input
                    id="ld-product-namespace"
                    v-model="productEditing.namespace"
                    class="settings-name"
                    placeholder="namespace трекера"
                  />
                  <input
                    id="ld-product-code"
                    v-model="productEditing.project_code"
                    class="settings-name"
                    placeholder="код проекта трекера"
                  />
                </div>
                <div>
                  <button
                    id="ld-product-save"
                    class="download"
                    type="button"
                    :disabled="busy"
                    @click="saveProduct"
                  >
                    Сохранить
                  </button>
                  <button
                    id="ld-product-cancel"
                    class="upload"
                    type="button"
                    @click="productEditing = null"
                  >
                    <span>Отмена</span>
                  </button>
                  <button
                    id="ld-product-delete"
                    class="upload"
                    type="button"
                    :hidden="!productEditing.id"
                    :disabled="busy"
                    @click="deleteProduct"
                  >
                    <span>Удалить проект</span>
                  </button>
                </div>
              </template>
            </div>
          </section>
          <section
            id="ld-pane-groups"
            class="settings-pane"
            aria-label="Настройки групп"
            :hidden="activeTab !== 'groups'"
          >
            <div class="settings-products-row">
              <nav
                id="ld-groups-products-nav"
                class="products settings-products"
                aria-label="Проекты"
              >
                <span
                  v-for="product in products"
                  :key="product.id"
                  class="product-tab"
                >
                  <button
                    type="button"
                    :aria-pressed="product.id === selectedProduct"
                    :disabled="busy"
                    @click="selectProduct(product, 'groups')"
                  >
                    {{ product.name }}
                  </button>
                </span>
              </nav>
            </div>
            <p class="settings-msg">
              Обращение попадает в первую (по порядку) группу среди его меток;
              «причина» — первая метка этой группы. Порядок групп задаётся
              стрелками.
            </p>
            <div id="ld-groups" class="settings-groups">
              <div
                v-for="group in managedGroups"
                :key="group.key"
                class="settings-group"
              >
                <div class="settings-group-head">
                  <button
                    class="icon-btn"
                    type="button"
                    title="Выше"
                    @click="moveGroup(group, -1)"
                  >
                    ↑
                  </button>
                  <button
                    class="icon-btn"
                    type="button"
                    title="Ниже"
                    @click="moveGroup(group, 1)"
                  >
                    ↓
                  </button>
                  <input v-model="group.name" class="settings-name" />
                  <button
                    class="icon-btn"
                    type="button"
                    title="Удалить группу"
                    @click="removeGroup(group)"
                  >
                    ✕
                  </button>
                </div>
                <div class="settings-labels">
                  <span
                    v-for="item in group.labels"
                    :key="item.label"
                    class="settings-tag"
                  >
                    <span>{{ item.label }}</span>
                    <button
                      type="button"
                      title="Убрать метку из группы"
                      @click="
                        group.labels = group.labels.filter(
                          (label) => label !== item,
                        )
                      "
                    >
                      ×
                    </button>
                  </span>
                  <span v-if="!group.labels.length" class="settings-tag"
                    >меток нет</span
                  >
                </div>
              </div>
            </div>
            <div>
              <button
                id="ld-add-group"
                class="upload"
                type="button"
                :disabled="busy"
                @click="addGroup"
              >
                <span>Добавить группу</span>
              </button>
            </div>
            <div
              class="panel"
              style="
                padding: 12px;
                display: flex;
                flex-direction: column;
                gap: 8px;
              "
            >
              <p class="settings-sub">
                Нераспределённые метки
                <span
                  id="ld-unassigned-badge"
                  class="tag"
                  :hidden="!unassigned.length"
                  >{{
                    unassigned.length
                      ? unassigned.length + ' не распределено'
                      : ''
                  }}</span
                >
              </p>
              <div id="ld-unassigned" class="settings-labels">
                <span
                  v-for="label in unassigned"
                  :key="label"
                  class="settings-tag"
                >
                  <span>{{ label }}</span>
                  <button
                    v-for="group in managedGroups"
                    :key="group.key"
                    class="pool-target"
                    type="button"
                    :title="
                      'Добавить в группу «' +
                      (group.name || 'Без названия') +
                      '»'
                    "
                    @click="group.labels.push({ label, category: null })"
                  >
                    {{ group.name || 'Без названия' }}
                  </button>
                </span>
              </div>
            </div>
          </section>
          <section
            id="ld-pane-sprints"
            class="settings-pane"
            aria-label="Настройки спринта"
            :hidden="activeTab !== 'sprints'"
          >
            <p class="settings-msg">
              Обращения считаются по датам спринтов: день обращения (по МСК)
              попадает в спринт, в чей диапазон он входит. Границы включительно,
              диапазоны не должны пересекаться.
            </p>
            <div id="ld-sprints" class="settings-groups">
              <div
                v-for="(sprint, index) in sprints"
                :key="sprint.key"
                class="settings-sprint"
              >
                <input
                  v-model="sprint.name"
                  class="settings-name"
                  placeholder="w47"
                />
                <input
                  v-model="sprint.date_from"
                  class="settings-date"
                  type="date"
                />
                <span class="dash">—</span>
                <input
                  v-model="sprint.date_to"
                  class="settings-date"
                  type="date"
                />
                <button
                  class="icon-btn"
                  type="button"
                  title="Удалить спринт"
                  @click="sprints.splice(index, 1)"
                >
                  ✕
                </button>
              </div>
            </div>
            <div>
              <button
                id="ld-add-sprint"
                class="upload"
                type="button"
                :disabled="busy"
                @click="addSprint"
              >
                <span>Добавить спринт</span>
              </button>
            </div>
          </section>
          <section
            id="ld-pane-labels"
            class="settings-pane"
            aria-label="Настройки меток"
            :hidden="activeTab !== 'labels'"
          >
            <p class="settings-msg">
              Расшифровка метки показывается на дашборде вместо её имени
              (например, «ls_trs_12» → «Проблемы с заявками 12 типа
              (спецзаявки)»). Пустое поле — показывать имя метки как есть.
              Свободную метку (не входящую ни в одну группу) можно удалить —
              вернуть её можно в блоке «Удалённые метки» ниже. Метки у каждого
              проекта свои — переключайте проекты вкладками выше.
            </p>
            <nav
              id="ld-labels-products"
              class="products settings-products"
              aria-label="Проекты"
            >
              <span
                v-for="product in products"
                :key="product.id"
                class="product-tab"
              >
                <button
                  type="button"
                  :aria-pressed="product.id === labelsProduct"
                  :disabled="busy"
                  @click="selectProduct(product, 'labels')"
                >
                  {{ product.name }}
                </button>
              </span>
            </nav>
            <input
              id="ld-labels-search"
              v-model="notesSearch"
              class="settings-name settings-search"
              type="search"
              placeholder="Поиск метки или расшифровки…"
              aria-label="Поиск метки"
            />
            <div id="ld-labels-list" class="settings-groups">
              <div
                v-for="item in noteItems"
                :key="item.label"
                class="settings-label-note"
              >
                <code>{{ item.label }}</code>
                <input
                  class="settings-name"
                  placeholder="расшифровка (пусто — показывать имя метки)"
                  :value="noteValue(item.label)"
                  @input="
                    notes[item.label] = (
                      $event.target as HTMLInputElement
                    ).value
                  "
                />
                <button
                  v-if="!item.groups?.length"
                  class="icon-btn"
                  type="button"
                  title="Удалить метку"
                  :disabled="busy"
                  @click="setHiddenLabel(item.label, true)"
                >
                  ✕
                </button>
              </div>
              <p v-if="!noteItems.length && !loading" class="settings-sub">
                Нет меток для этого проекта
              </p>
            </div>
            <div id="ld-labels-hidden" class="settings-groups">
              <p v-if="hiddenNotes.length" class="settings-sub">
                Удалённые метки — их можно вернуть в список
              </p>
              <div
                v-for="label in hiddenNotes"
                :key="label"
                class="settings-label-note"
              >
                <code>{{ label }}</code>
                <button
                  class="icon-btn"
                  type="button"
                  title="Вернуть метку в список"
                  :disabled="busy"
                  @click="setHiddenLabel(label, false)"
                >
                  ↺
                </button>
              </div>
            </div>
          </section>
          <section
            id="ld-pane-users"
            class="settings-pane"
            aria-label="Пользователи"
            :hidden="activeTab !== 'users'"
          >
            <p class="settings-msg">
              Роль задаёт стартовый набор функций, чекбоксы — точную настройку
              для каждого пользователя. Свою роль и функции изменить нельзя.
            </p>
            <div id="ld-users-list" class="settings-groups">
              <div
                v-for="item in users"
                :key="item.username"
                class="settings-user"
              >
                <span class="settings-user-name">{{
                  item.display_name || item.username
                }}</span>
                <span class="settings-user-login">{{ item.username }}</span>
                <span class="settings-tag">{{
                  USER_ROLES[item.role] || item.role
                }}</span>
                <button
                  v-if="user?.is_admin"
                  class="upload"
                  type="button"
                  :disabled="busy"
                  @click="selectUser(item)"
                >
                  Изменить
                </button>
              </div>
            </div>
            <div>
              <button
                id="ld-add-user"
                class="upload"
                type="button"
                :hidden="!!userEditing || !user?.is_admin"
                :disabled="busy"
                @click="selectUser()"
              >
                <span>Добавить пользователя</span>
              </button>
            </div>
            <div id="ld-user-card">
              <div v-if="userEditing" class="panel settings-user-card">
                <h3>
                  {{
                    userEditing.isNew
                      ? 'Новый пользователь'
                      : 'Пользователь «' + userEditing.username + '»'
                  }}
                </h3>
                <label class="settings-user-field"
                  >Имя<input
                    v-model="userEditing.display_name"
                    class="settings-name"
                /></label>
                <label v-if="userEditing.isNew" class="settings-user-field"
                  >Логин (SSO)<input
                    v-model="userEditing.username"
                    class="settings-name"
                /></label>
                <label class="settings-user-field"
                  >Роль
                  <select
                    v-model="userEditing.role"
                    class="settings-name"
                    :disabled="editingSelf"
                    @change="applyRolePreset"
                  >
                    <option
                      v-for="(label, role) in USER_ROLES"
                      :key="role"
                      :value="role"
                    >
                      {{ label }}
                    </option>
                  </select>
                </label>
                <div class="settings-user-perms">
                  <label
                    v-for="func in USER_FUNCTIONS"
                    :key="func.key"
                    class="settings-user-perm"
                  >
                    <input
                      v-model="userEditing.permissions"
                      type="checkbox"
                      :value="func.key"
                      :disabled="editingSelf"
                    />{{ ' ' + func.label }}
                  </label>
                </div>
                <div class="settings-user-actions">
                  <button
                    class="download"
                    type="button"
                    :disabled="busy"
                    @click="saveUser"
                  >
                    Сохранить
                  </button>
                  <button
                    class="upload"
                    type="button"
                    @click="userEditing = null"
                  >
                    Отмена
                  </button>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
      <div class="settings-actions">
        <button
          id="ld-labels-reload"
          class="upload"
          type="button"
          :hidden="!has('settings')"
          :disabled="busy"
          @click="reload"
        >
          <span>Обновить</span>
        </button>
        <button
          id="ld-settings-save"
          class="download"
          type="button"
          :hidden="!has('settings') && !has('sprints')"
          :disabled="busy"
          @click="save"
        >
          Сохранить
        </button>
      </div>
      <p id="ld-settings-msg" class="settings-msg">{{ message }}</p>
    </div>
  </div>
</template>
