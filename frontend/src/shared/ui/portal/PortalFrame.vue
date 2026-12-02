<script setup lang="ts">
import './portal-tokens.css';

defineSlots<{
  header(): unknown;
  default(): unknown;
}>();
</script>

<template>
  <div class="portal-theme frame" lang="ru">
    <div class="shell"><slot name="header" /></div>
    <main class="shell content"><slot /></main>
  </div>
</template>

<style scoped>
.frame {
  min-height: 100vh;
  background:
    radial-gradient(ellipse at 92% 10%, var(--portal-glow) 0%, transparent 48%),
    var(--portal-surface);
}

.shell {
  width: min(var(--portal-shell-max), calc(100% - var(--portal-shell-gutter)));
  margin: auto;
}

.content {
  padding: clamp(52px, 8vw, 108px) 0 64px;
}
</style>
