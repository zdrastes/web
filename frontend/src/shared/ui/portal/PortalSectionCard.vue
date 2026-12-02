<script setup lang="ts">
defineProps<{
  href: string;
  /** Палитра и иллюстрация раздела. */
  variant: 'analytics' | 'tasks' | 'employee';
  title: string;
  description: string;
  action: string;
}>();
</script>

<template>
  <a :href="href" :data-portal-section="variant" class="tile" :class="variant">
    <span class="orbit" aria-hidden="true"></span>
    <span class="art" aria-hidden="true">
      <template v-if="variant === 'analytics'">
        <span v-for="bar in 4" :key="bar"></span>
      </template>
      <span v-else>{{ variant === 'tasks' ? '✓' : '✦' }}</span>
    </span>
    <h2 class="title">{{ title }}</h2>
    <p class="description">{{ description }}</p>
    <span class="action"
      >{{ action }} <span class="arrow" aria-hidden="true">↗</span></span
    >
  </a>
</template>

<style scoped>
.tile {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  min-height: var(--portal-card-height);
  padding: var(--portal-card-padding);
  border-radius: var(--portal-card-radius);
  border: 1px solid var(--portal-card-border);
  color: var(--card-text);
  background: var(--card-surface);
  text-decoration: none;
  transition:
    transform 0.18s,
    box-shadow 0.18s;
}

.tile:hover {
  transform: translateY(-4px);
  box-shadow: var(--portal-card-hover-shadow);
}

.tile:focus-visible {
  outline: 3px solid var(--portal-focus);
  outline-offset: 5px;
}

.analytics {
  --card-surface: linear-gradient(135deg, #25183f, #4d297b);
  --card-text: white;
  --card-description: #e9dcfc;
}

.tasks {
  --card-surface: linear-gradient(140deg, #fff7ee, #f4e4fa);
  --card-text: #423154;
  --card-description: #655471;
}

.employee {
  --card-surface: linear-gradient(135deg, #f5fffb, #d9efe8);
  --card-text: #162d28;
  --card-description: #425e54;
}

.title {
  font-size: var(--portal-card-title-size);
  letter-spacing: -0.045em;
  margin: 0 0 9px;
  line-height: 1.1;
}

.description {
  line-height: 1.5;
  font-size: 15px;
  margin: 0 0 26px;
  max-width: 307px;
  color: var(--card-description);
}

.action {
  margin-top: auto;
  display: flex;
  align-items: center;
  gap: 10px;
  font-weight: 650;
}

.arrow {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border: 1px solid currentcolor;
  border-radius: 50%;
  font-size: 20px;
}

.art {
  height: var(--portal-card-art-height);
  display: flex;
  align-items: flex-end;
  gap: 5px;
  margin: 0 0 var(--portal-card-art-gap);
}

.analytics .art span {
  width: 13px;
  height: 24px;
  background: #d6b5ff;
  border-radius: 4px;
}

.tasks .art span {
  width: 48px;
  height: 48px;
  display: grid;
  place-items: center;
  border: 1px solid #bda5ce;
  border-radius: 14px;
  color: #603e7c;
  font-size: 24px;
}

.employee .art span {
  height: 50px;
  width: 50px;
  border: 1px solid #467c68;
  border-radius: 16px;
  display: grid;
  place-items: center;
  color: #285e4b;
  font-size: 27px;
}

.analytics .art span:nth-child(2) {
  height: 36px;
}

.analytics .art span:nth-child(3) {
  height: 30px;
}

.analytics .art span:nth-child(4) {
  height: 53px;
}

.orbit {
  position: absolute;
  border: 1px solid currentcolor;
  border-radius: 50%;
  width: 350px;
  height: 350px;
  right: -141px;
  top: -86px;
  opacity: 0.17;
  z-index: -1;
  box-shadow:
    0 0 0 25px #ffffff35,
    0 0 0 50px #ffffff25;
}

@media (prefers-reduced-motion: reduce) {
  .tile {
    transition: none;
  }

  .tile:hover {
    transform: none;
  }
}
</style>
