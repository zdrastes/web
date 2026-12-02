<script setup lang="ts">
const colors = [
  ['Поверхность', '--portal-surface'],
  ['Фоновое свечение', '--portal-glow'],
  ['Основной текст', '--portal-text'],
  ['Вторичный текст', '--portal-text-secondary'],
  ['Фокус карточки', '--portal-focus'],
];
</script>

<template>
  <section class="tokens" aria-label="Токены портала">
    <h1>Токены портала</h1>
    <dl>
      <div v-for="[label, token] in colors" :key="token">
        <dt>{{ label }}</dt>
        <dd>
          <span
            class="swatch"
            aria-hidden="true"
            :style="{ backgroundColor: 'var(' + token + ')' }"
          ></span>
          <code>{{ token }}</code>
        </dd>
      </div>
    </dl>
    <p>Шрифт портала — Segoe UI. Заголовок масштабируется с шириной окна.</p>
  </section>
</template>

<style scoped>
.tokens {
  max-width: 40rem;
}

.tokens dl {
  display: grid;
  gap: 1rem;
}

.tokens dd {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin: 0.25rem 0 0;
}

.swatch {
  width: 2rem;
  height: 2rem;
  border: 1px solid var(--portal-card-border);
}
</style>
