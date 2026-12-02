<script setup lang="ts">
defineProps<{
  title: string;
  description: string;
}>();
</script>

<template>
  <h1 class="title">{{ title }}</h1>
  <p class="description">{{ description }}</p>
</template>

<style scoped>
.title {
  font-size: var(--portal-title-size);
  line-height: 0.99;
  letter-spacing: -0.065em;
  margin: 0 0 20px;
  max-width: 780px;
  font-weight: 750;
}

.description {
  font-size: var(--portal-intro-size);
  color: var(--portal-text-secondary);
  margin: 0 0 38px;
  line-height: 1.5;
  max-width: 650px;
}
</style>
