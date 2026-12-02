<script setup lang="ts">
import { useFoundationStore } from './foundation-store';

const probe = useFoundationStore();
</script>

<template>
  <main class="probe">
    <h1>SupportHub Foundation</h1>
    <button type="button" :disabled="probe.confirmed" @click="probe.confirm">
      Проверить состояние
    </button>
    <p role="status">
      {{ probe.confirmed ? 'Состояние обновлено' : 'Готово к проверке' }}
    </p>
  </main>
</template>

<style scoped>
.probe {
  max-inline-size: 40rem;
  margin: 2rem auto;
  padding-inline: 1rem;
  font-family: system-ui, sans-serif;
}
</style>
