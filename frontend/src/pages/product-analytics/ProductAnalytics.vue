<script setup lang="ts">
import { onMounted, useTemplateRef } from 'vue';
import AnalyticsReport from './AnalyticsReport.vue';
import AnalyticsSettings from './AnalyticsSettings.vue';
import type { ReportData } from './analytics-report';
import { useAnalyticsSession } from './useAnalyticsSession';

const props = defineProps<{
  offline?: { data: ReportData; sourceName: string; sourceSheet: string };
}>();

const {
  me,
  login,
  report: liveReport,
  syncStatus,
  syncing,
  message,
  settingsOpen,
  dateFrom,
  dateTo,
  hasPermission,
  api,
  changeRange,
  clearRange,
  loadData,
  refresh,
  logout,
  init,
} = useAnalyticsSession<ReportData>();
const report = useTemplateRef('report');
const help = useTemplateRef('help');

onMounted(() => {
  if (!props.offline) void init();
});
</script>

<template>
  <div id="analytics-l2-dashboard">
    <header class="topbar">
      <div class="brand supporthub-heading">
        <a
          id="ld-brand-home"
          :href="me ? '/portal/' : '/'"
          aria-label="SupportHub — главная"
          ><span
            class="supporthub-logo"
            role="img"
            aria-label="SupportHub"
          ></span></a
        ><span class="supporthub-caption"
          ><strong>Аналитика</strong
          ><span class="supporthub-subtitle">Обращения и продукты</span></span
        >
      </div>
      <div class="source">
        <span id="ld-sync-status" class="sync-status" :hidden="!syncStatus">{{
          syncStatus
        }}</span>
        <button
          id="ld-refresh"
          class="upload"
          type="button"
          :hidden="!hasPermission('sync')"
          :disabled="syncing"
          @click="refresh"
        >
          <span>{{ syncing ? 'Обновляю…' : 'Обновить' }}</span>
        </button>
        <button
          id="ld-settings"
          class="upload"
          type="button"
          :hidden="!['settings', 'sprints', 'users'].some(hasPermission)"
          @click="settingsOpen = true"
        >
          <span>Настройки</span>
        </button>
        <button
          id="ld-download"
          class="download"
          type="button"
          :hidden="!hasPermission('dashboard')"
          :disabled="report?.downloading"
          @click="report?.download()"
        >
          Скачать HTML
        </button>
        <button
          id="portal-help-button"
          class="upload"
          type="button"
          aria-label="Помощь"
          aria-haspopup="dialog"
          title="Помощь"
          :hidden="!me"
          @click="help?.showModal()"
        >
          ?
        </button>
        <span id="ld-user" class="user-chip" :hidden="!me">{{
          me?.display_name || me?.username
        }}</span>
        <button
          id="ld-logout"
          class="upload"
          type="button"
          :hidden="!me"
          @click="logout"
        >
          <span>Выйти</span>
        </button>
      </div>
    </header>
    <AnalyticsReport
      ref="report"
      :data="offline?.data ?? liveReport?.data ?? null"
      :source-name="offline?.sourceName ?? (liveReport ? 'WB Tracker' : '')"
      :source-sheet="offline?.sourceSheet ?? null"
      :custom-period="liveReport?.customPeriod"
      :allow-period="hasPermission('period')"
      :main-back="!!me"
      :message="message.text"
      :message-error="message.error"
      :date-from="dateFrom"
      :date-to="dateTo"
      @update:date-from="
        dateFrom = $event;
        changeRange();
      "
      @update:date-to="
        dateTo = $event;
        changeRange();
      "
      @week-change="clearRange"
    />
  </div>

  <div id="ld-login" class="auth-overlay" :hidden="!login">
    <div class="panel auth-panel">
      <h2>Вход</h2>
      <p>
        Вход выполняется через корпоративный SSO — учётные данные вводятся на
        его странице.
      </p>
      <a class="download" href="/auth/login">Войти через SSO</a>
    </div>
  </div>
  <AnalyticsSettings
    v-if="!offline"
    :open="settingsOpen"
    :user="me"
    :api="api"
    @close="settingsOpen = false"
    @saved="loadData"
  />
  <dialog id="portal-help" ref="help" aria-labelledby="portal-help-title">
    <div class="portal-help-head">
      <h2 id="portal-help-title">Помощь</h2>
      <button id="portal-help-close" type="button" @click="help?.close()">
        Закрыть
      </button>
    </div>
    <details>
      <summary>Как выбрать период</summary>
      <p>Используйте список «Отчётная неделя» или задайте свой диапазон дат.</p>
    </details>
    <details>
      <summary>Как открыть динамику</summary>
      <p>В сводке выберите продукт или причину, чтобы перейти к графикам.</p>
    </details>
    <details>
      <summary>Как скачать отчёт</summary>
      <p>Кнопка «Скачать HTML» расположена в верхней панели.</p>
    </details>
  </dialog>
</template>
