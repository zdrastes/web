<script setup lang="ts">
import {
  PortalFrame,
  PortalGrid,
  PortalHeader,
  PortalIntro,
  PortalSectionCard,
} from '../../shared/ui/portal';
import { sectionCards } from './sections';
</script>

<template>
  <PortalFrame>
    <template #header>
      <PortalHeader
        home-href="/portal/"
        title="Главная"
        subtitle="Рабочий портал"
      />
    </template>
    <PortalIntro
      title="Рабочий портал L2"
      description="Отчёты по продуктам, расписание и задачи команды."
    />
    <PortalGrid>
      <PortalSectionCard
        v-for="card in sectionCards"
        :key="card.variant"
        v-bind="card"
      />
    </PortalGrid>
  </PortalFrame>
</template>
