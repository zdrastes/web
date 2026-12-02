<script setup lang="ts">
defineSlots<{
  /** Карточки в порядке обхода клавишей Tab. */
  default(): unknown;
}>();
</script>

<template>
  <div class="grid"><slot /></div>
</template>

<style scoped>
.grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--portal-grid-gap);
}

@media (width >= 681px) {
  :slotted([data-portal-section='employee']) {
    grid-column: 2;
    grid-row: 1;
  }

  :slotted([data-portal-section='tasks']) {
    grid-column: 1;
    grid-row: 2;
  }
}

@media (width <= 680px) {
  .grid {
    grid-template-columns: 1fr;
  }
}
</style>
