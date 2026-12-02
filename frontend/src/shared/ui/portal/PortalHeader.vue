<script setup lang="ts">
defineProps<{
  homeHref: string;
  title: string;
  subtitle: string;
}>();
</script>

<template>
  <header class="header">
    <div class="brand">
      <a :href="homeHref" class="home" aria-label="SupportHub — главная">
        <span class="logo" role="img" aria-label="SupportHub"></span>
      </a>
      <span class="caption">
        <strong>{{ title }}</strong>
        <span class="subtitle">{{ subtitle }}</span>
      </span>
    </div>
    <span class="note">SupportHub</span>
  </header>
</template>

<style scoped>
.header {
  min-height: var(--portal-header-height);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  border-bottom: 1px solid var(--portal-header-rule);
}

.brand {
  display: flex;
  align-items: center;
  gap: var(--portal-brand-gap);
  min-width: 0;
}

.home {
  display: inline-flex;
  flex: none;
  border-radius: var(--portal-brand-radius);
  color: inherit;
  text-decoration: none;
}

.home:focus-visible {
  outline: 2px solid var(--portal-brand-focus);
  outline-offset: 3px;
}

.logo {
  display: inline-block;
  flex: none;
  width: var(--portal-brand-width);
  aspect-ratio: 6 / 1;
  border-radius: var(--portal-brand-radius);
  vertical-align: middle;
  background: url('./supporthub-logo.png') center / contain no-repeat;
}

.caption {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 12px;
  min-width: 0;
  font-size: 14px;
  line-height: 1.3;
  color: var(--portal-caption);
}

.subtitle {
  padding-inline-start: 12px;
  border-inline-start: 1px solid var(--portal-caption-rule);
  font-size: 12px;
  font-weight: 400;
  color: var(--portal-caption-secondary);
}

.note {
  color: var(--portal-note);
  font-size: 13px;
}

@media (width <= 680px) {
  .note {
    font-size: 12px;
  }
}

@media (width <= 650px) {
  .caption {
    flex-direction: column;
    align-items: flex-start;
  }

  .subtitle {
    padding-inline-start: 0;
    border-inline-start: 0;
  }
}
</style>
